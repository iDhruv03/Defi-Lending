// backend/creditScoring.js
// ─────────────────────────────────────────────────────────────────────────────
//  Credit Scoring Engine
//  Implements a simplified k-NN inspired scoring system + formula fallback.
//  In production you'd load a trained model; here we use a weighted formula
//  with k-NN style nearest-neighbour lookup against a reference dataset.
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Reference dataset for k-NN lookup.
 * Each entry: { incomeUSD, existingDebt, loanAmountUSD, employmentYears, creditScore (label) }
 */
const REFERENCE_PROFILES = [
  { incomeUSD: 80000, existingDebt: 5000,  loanAmountUSD: 10000, employmentYears: 8, creditScore: 780 },
  { incomeUSD: 40000, existingDebt: 15000, loanAmountUSD: 20000, employmentYears: 2, creditScore: 580 },
  { incomeUSD: 60000, existingDebt: 8000,  loanAmountUSD: 15000, employmentYears: 5, creditScore: 680 },
  { incomeUSD: 120000,existingDebt: 0,     loanAmountUSD: 50000, employmentYears: 12,creditScore: 820 },
  { incomeUSD: 30000, existingDebt: 25000, loanAmountUSD: 30000, employmentYears: 1, creditScore: 450 },
  { incomeUSD: 50000, existingDebt: 10000, loanAmountUSD: 12000, employmentYears: 4, creditScore: 650 },
  { incomeUSD: 95000, existingDebt: 2000,  loanAmountUSD: 25000, employmentYears: 10,creditScore: 800 },
  { incomeUSD: 25000, existingDebt: 30000, loanAmountUSD: 10000, employmentYears: 0, creditScore: 380 },
  { incomeUSD: 70000, existingDebt: 6000,  loanAmountUSD: 18000, employmentYears: 7, creditScore: 730 },
  { incomeUSD: 45000, existingDebt: 12000, loanAmountUSD: 8000,  employmentYears: 3, creditScore: 620 },
];

/**
 * Normalise a value to [0, 1] given domain min/max.
 */
function normalise(value, min, max) {
  if (max === min) return 0;
  return (value - min) / (max - min);
}

const FEATURE_RANGES = {
  incomeUSD:       { min: 0,      max: 200000 },
  existingDebt:    { min: 0,      max: 100000 },
  loanAmountUSD:   { min: 0,      max: 100000 },
  employmentYears: { min: 0,      max: 40     },
};

/**
 * Euclidean distance between two feature vectors.
 */
function euclideanDistance(a, b) {
  const keys = ["incomeUSD", "existingDebt", "loanAmountUSD", "employmentYears"];
  let sum = 0;
  for (const key of keys) {
    const na = normalise(a[key], FEATURE_RANGES[key].min, FEATURE_RANGES[key].max);
    const nb = normalise(b[key], FEATURE_RANGES[key].min, FEATURE_RANGES[key].max);
    sum += (na - nb) ** 2;
  }
  return Math.sqrt(sum);
}

/**
 * k-NN credit score prediction (k=3).
 */
function knnCreditScore(applicant, k = 3) {
  const distances = REFERENCE_PROFILES.map((ref) => ({
    distance: euclideanDistance(applicant, ref),
    creditScore: ref.creditScore,
  }));
  distances.sort((a, b) => a.distance - b.distance);
  const neighbours = distances.slice(0, k);
  const avg = neighbours.reduce((s, n) => s + n.creditScore, 0) / k;
  return Math.round(avg);
}

/**
 * Formula-based score (backup / cross-check).
 * Weights: income 35%, debt-to-income 30%, employment 20%, loan-to-income 15%
 */
function formulaCreditScore(applicant) {
  const { incomeUSD, existingDebt, loanAmountUSD, employmentYears } = applicant;

  const incomeScore       = Math.min((incomeUSD / 150000) * 100, 100);
  const dti               = incomeUSD > 0 ? existingDebt / incomeUSD : 1;
  const dtiScore          = Math.max(0, (1 - dti) * 100);
  const empScore          = Math.min((employmentYears / 15) * 100, 100);
  const lti               = incomeUSD > 0 ? loanAmountUSD / incomeUSD : 1;
  const ltiScore          = Math.max(0, (1 - lti) * 100);

  const composite = (
    incomeScore * 0.35 +
    dtiScore    * 0.30 +
    empScore    * 0.20 +
    ltiScore    * 0.15
  );

  // Map composite [0,100] → FICO-like [300,850]
  return Math.round(300 + (composite / 100) * 550);
}

/**
 * Ensemble: average kNN and formula scores.
 */
function computeCreditScore(applicant) {
  const knn     = knnCreditScore(applicant);
  const formula = formulaCreditScore(applicant);
  const final   = Math.round((knn + formula) / 2);
  return { knnScore: knn, formulaScore: formula, finalScore: final };
}

/**
 * Convert credit score to risk score (0-100, lower = better).
 * And determine approval.
 */
function evaluateLoan(applicant) {
  const { finalScore, knnScore, formulaScore } = computeCreditScore(applicant);

  // Risk score: invert FICO mapping
  const riskScore = Math.round(((850 - finalScore) / 550) * 100);

  // Approval thresholds
  const approved = finalScore >= 600;

  // Suggested interest rate (basis points): higher risk → higher rate
  let interestRateBps;
  if (finalScore >= 750)      interestRateBps = 300;   // 3%
  else if (finalScore >= 700) interestRateBps = 500;   // 5%
  else if (finalScore >= 650) interestRateBps = 700;   // 7%
  else if (finalScore >= 600) interestRateBps = 1000;  // 10%
  else                        interestRateBps = 1500;  // 15% (rejected)

  const reason = approved
    ? `Credit score ${finalScore} meets minimum threshold (600).`
    : `Credit score ${finalScore} is below minimum threshold (600).`;

  return {
    creditScore:     finalScore,
    knnScore,
    formulaScore,
    riskScore,
    approved,
    interestRateBps,
    reason,
    breakdown: {
      debtToIncomeRatio: applicant.incomeUSD > 0
        ? (applicant.existingDebt / applicant.incomeUSD).toFixed(2)
        : "N/A",
      loanToIncomeRatio: applicant.incomeUSD > 0
        ? (applicant.loanAmountUSD / applicant.incomeUSD).toFixed(2)
        : "N/A",
    },
  };
}

module.exports = { evaluateLoan, computeCreditScore };
