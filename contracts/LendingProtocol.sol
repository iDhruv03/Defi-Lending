// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

/**
 * @title LendingProtocol
 * @dev Decentralized lending platform with collateral, credit scoring, and liquidation
 */
contract LendingProtocol {

    // ─────────────────────────────────────────────
    //  ENUMS
    // ─────────────────────────────────────────────
    enum LoanStatus { None, Pending, Approved, Rejected, Repaid, Liquidated }

    // ─────────────────────────────────────────────
    //  STRUCTS
    // ─────────────────────────────────────────────
    struct BorrowerProfile {
        string  name;
        uint256 incomeUSD;       // annual income in USD (off-chain, stored for reference)
        uint256 creditScore;     // 300-850 range
        bool    registered;
    }

    struct Loan {
        uint256 id;
        address borrower;
        uint256 collateralWei;   // ETH locked as collateral (in wei)
        uint256 loanAmountWei;   // loan disbursed (in wei)
        uint256 interestRate;    // annual rate in basis points (e.g. 500 = 5%)
        uint256 startTime;
        uint256 dueTime;         // unix timestamp
        LoanStatus status;
        uint256 riskScore;       // 0-100 from oracle
    }

    // ─────────────────────────────────────────────
    //  STATE
    // ─────────────────────────────────────────────
    address public owner;
    address public oracle;       // trusted backend oracle address

    uint256 public loanCounter;
    uint256 public constant HEALTH_FACTOR_THRESHOLD = 1e18; // 1.0 in fixed-point (1e18)
    uint256 public constant COLLATERAL_RATIO = 150;          // 150% min collateral
    uint256 public constant LIQUIDATION_BONUS = 5;           // 5% bonus for liquidators

    mapping(address => BorrowerProfile) public profiles;
    mapping(address => uint256)         public collateralBalance;  // free collateral
    mapping(address => uint256)         public debtBalance;        // outstanding debt
    mapping(uint256  => Loan)           public loans;
    mapping(address  => uint256[])      public userLoans;          // borrower → loan IDs

    // ─────────────────────────────────────────────
    //  EVENTS
    // ─────────────────────────────────────────────
    event ProfileUpdated(address indexed user, uint256 creditScore);
    event CollateralDeposited(address indexed user, uint256 amount);
    event CollateralWithdrawn(address indexed user, uint256 amount);
    event LoanRequested(uint256 indexed loanId, address indexed borrower, uint256 amount);
    event LoanApproved(uint256 indexed loanId, address indexed borrower);
    event LoanRejected(uint256 indexed loanId, address indexed borrower, string reason);
    event LoanRepaid(uint256 indexed loanId, address indexed borrower, uint256 totalPaid);
    event LoanLiquidated(uint256 indexed loanId, address indexed borrower, address indexed liquidator);
    event OracleUpdated(address indexed newOracle);

    // ─────────────────────────────────────────────
    //  MODIFIERS
    // ─────────────────────────────────────────────
    modifier onlyOwner() {
        require(msg.sender == owner, "Not owner");
        _;
    }

    modifier onlyOracle() {
        require(msg.sender == oracle, "Not oracle");
        _;
    }

    modifier onlyRegistered() {
        require(profiles[msg.sender].registered, "Profile not registered");
        _;
    }

    modifier loanExists(uint256 loanId) {
        require(loans[loanId].borrower != address(0), "Loan does not exist");
        _;
    }

    // ─────────────────────────────────────────────
    //  CONSTRUCTOR
    // ─────────────────────────────────────────────
    constructor(address _oracle) {
        owner  = msg.sender;
        oracle = _oracle;
    }

    // ─────────────────────────────────────────────
    //  ADMIN
    // ─────────────────────────────────────────────
    function setOracle(address _oracle) external onlyOwner {
        oracle = _oracle;
        emit OracleUpdated(_oracle);
    }

    function fundContract() external payable onlyOwner {}

    function withdrawFunds(uint256 amount) external onlyOwner {
        require(address(this).balance >= amount, "Insufficient contract balance");
        payable(owner).transfer(amount);
    }

    // ─────────────────────────────────────────────
    //  PROFILE MANAGEMENT
    // ─────────────────────────────────────────────
    /**
     * @dev Register or update a borrower profile.
     *      creditScore is set by the oracle; user supplies name & income for off-chain reference.
     */
    function updateProfile(string calldata name, uint256 incomeUSD) external {
        profiles[msg.sender] = BorrowerProfile({
            name:        name,
            incomeUSD:   incomeUSD,
            creditScore: profiles[msg.sender].creditScore, // preserve existing score
            registered:  true
        });
        emit ProfileUpdated(msg.sender, profiles[msg.sender].creditScore);
    }

    /**
     * @dev Oracle updates borrower's on-chain credit score after off-chain evaluation.
     */
    function setCreditScore(address borrower, uint256 score) external onlyOracle {
        require(score <= 850, "Score out of range");
        require(profiles[borrower].registered, "Profile not registered");
        profiles[borrower].creditScore = score;
        emit ProfileUpdated(borrower, score);
    }

    // ─────────────────────────────────────────────
    //  COLLATERAL
    // ─────────────────────────────────────────────
    function depositCollateral() external payable onlyRegistered {
        require(msg.value > 0, "Must deposit ETH");
        collateralBalance[msg.sender] += msg.value;
        emit CollateralDeposited(msg.sender, msg.value);
    }

    function withdrawCollateral(uint256 amount) external onlyRegistered {
        require(collateralBalance[msg.sender] >= amount, "Insufficient free collateral");
        // Ensure HF stays healthy after withdrawal
        uint256 newCollateral = collateralBalance[msg.sender] - amount;
        if (debtBalance[msg.sender] > 0) {
            uint256 hf = calculateHealthFactor(newCollateral, debtBalance[msg.sender]);
            require(hf >= HEALTH_FACTOR_THRESHOLD, "Withdrawal would breach health factor");
        }
        collateralBalance[msg.sender] -= amount;
        payable(msg.sender).transfer(amount);
        emit CollateralWithdrawn(msg.sender, amount);
    }

    // ─────────────────────────────────────────────
    //  LOAN LIFECYCLE
    // ─────────────────────────────────────────────
    /**
     * @dev Step 1 – borrower requests a loan. Creates a Pending loan record.
     * @param loanAmountWei  Desired loan in wei
     * @param durationDays   Loan tenure in days
     */
    function requestLoan(uint256 loanAmountWei, uint256 durationDays)
        external
        onlyRegistered
        returns (uint256 loanId)
    {
        require(loanAmountWei > 0, "Loan amount must be > 0");
        require(durationDays >= 1 && durationDays <= 365, "Duration 1-365 days");

        // Collateral check: borrower must have 150% collateral
        uint256 required = (loanAmountWei * COLLATERAL_RATIO) / 100;
        require(collateralBalance[msg.sender] >= required, "Insufficient collateral (need 150%)");

        loanId = ++loanCounter;
        loans[loanId] = Loan({
            id:             loanId,
            borrower:       msg.sender,
            collateralWei:  collateralBalance[msg.sender],
            loanAmountWei:  loanAmountWei,
            interestRate:   500,    // default 5% APR; oracle may override
            startTime:      block.timestamp,
            dueTime:        block.timestamp + (durationDays * 1 days),
            status:         LoanStatus.Pending,
            riskScore:      0
        });
        userLoans[msg.sender].push(loanId);

        emit LoanRequested(loanId, msg.sender, loanAmountWei);
    }

    /**
     * @dev Step 2 – Oracle approves or rejects the loan after off-chain credit evaluation.
     */
    function approveLoan(uint256 loanId, uint256 riskScore, uint256 interestRateBps)
        external
        onlyOracle
        loanExists(loanId)
    {
        Loan storage loan = loans[loanId];
        require(loan.status == LoanStatus.Pending, "Loan not pending");

        loan.riskScore    = riskScore;
        loan.interestRate = interestRateBps;
        loan.status       = LoanStatus.Approved;

        // Lock collateral and update debt
        address borrower = loan.borrower;
        debtBalance[borrower] += loan.loanAmountWei;

        // Disburse loan
        require(address(this).balance >= loan.loanAmountWei, "Protocol underfunded");
        payable(borrower).transfer(loan.loanAmountWei);

        emit LoanApproved(loanId, borrower);
    }

    function rejectLoan(uint256 loanId, string calldata reason)
        external
        onlyOracle
        loanExists(loanId)
    {
        Loan storage loan = loans[loanId];
        require(loan.status == LoanStatus.Pending, "Loan not pending");
        loan.status = LoanStatus.Rejected;
        emit LoanRejected(loanId, loan.borrower, reason);
    }

    /**
     * @dev Step 3 – Borrower repays the loan (principal + interest).
     */
    function repayLoan(uint256 loanId) external payable loanExists(loanId) {
        Loan storage loan = loans[loanId];
        require(loan.borrower == msg.sender, "Not your loan");
        require(loan.status == LoanStatus.Approved, "Loan not active");

        uint256 interest     = calculateInterest(loan);
        uint256 totalOwed    = loan.loanAmountWei + interest;
        require(msg.value >= totalOwed, "Insufficient repayment amount");

        loan.status = LoanStatus.Repaid;
        debtBalance[msg.sender] -= loan.loanAmountWei;

        // Refund excess
        if (msg.value > totalOwed) {
            payable(msg.sender).transfer(msg.value - totalOwed);
        }

        emit LoanRepaid(loanId, msg.sender, totalOwed);
    }

    // ─────────────────────────────────────────────
    //  LIQUIDATION
    // ─────────────────────────────────────────────
    /**
     * @dev Anyone can liquidate an undercollateralised loan (HF < 1).
     *      Liquidator receives collateral with a bonus.
     */
    function liquidateLoan(uint256 loanId) external loanExists(loanId) {
        Loan storage loan = loans[loanId];
        require(loan.status == LoanStatus.Approved, "Loan not active");

        address borrower = loan.borrower;
        uint256 hf = calculateHealthFactor(
            collateralBalance[borrower],
            debtBalance[borrower]
        );
        require(hf < HEALTH_FACTOR_THRESHOLD, "Health factor is healthy");

        loan.status = LoanStatus.Liquidated;

        uint256 collateral = collateralBalance[borrower];
        uint256 bonus      = (collateral * LIQUIDATION_BONUS) / 100;
        uint256 payout     = collateral + bonus;

        collateralBalance[borrower] = 0;
        debtBalance[borrower]       = 0;

        // Cap payout to contract balance
        if (payout > address(this).balance) {
            payout = address(this).balance;
        }

        payable(msg.sender).transfer(payout);

        emit LoanLiquidated(loanId, borrower, msg.sender);
    }

    // ─────────────────────────────────────────────
    //  VIEW / PURE HELPERS
    // ─────────────────────────────────────────────
    /**
     * @dev Health Factor = (collateral * 1e18) / debt
     *      Returned as fixed-point 1e18. HF of 1.5 → 1.5e18.
     */
    function calculateHealthFactor(uint256 collateral, uint256 debt)
        public
        pure
        returns (uint256)
    {
        if (debt == 0) return type(uint256).max;
        return (collateral * 1e18) / debt;
    }

    /**
     * @dev Simple pro-rated interest = principal * rate * elapsed / (365 days * 10000)
     */
    function calculateInterest(Loan memory loan) public view returns (uint256) {
        uint256 elapsed  = block.timestamp - loan.startTime;
        uint256 interest = (loan.loanAmountWei * loan.interestRate * elapsed) /
                           (365 days * 10_000);
        return interest;
    }

    function getUserLoans(address user) external view returns (uint256[] memory) {
        return userLoans[user];
    }

    function getLoan(uint256 loanId) external view returns (Loan memory) {
        return loans[loanId];
    }

    function getHealthFactor(address user) external view returns (uint256) {
        return calculateHealthFactor(collateralBalance[user], debtBalance[user]);
    }

    function getContractBalance() external view returns (uint256) {
        return address(this).balance;
    }

    receive() external payable {}
}
