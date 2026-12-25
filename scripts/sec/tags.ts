/// <reference lib="esnext" />
/**
 * XBRL tags behind every field of the SEC layer (screener plan 1.2). Per period the first tag of a list that has a value wins,
 * so an older and a newer tag of one line (SalesRevenueNet, then RevenueFromContractWithCustomer...) join into one series.
 * The `us-gaap` tags come first, then the `ifrs-full` synonyms of the `ifrs` lists (plan 1.3, base: the synonym list of the
 * fundamentals repo): a filer that moved from US GAAP to IFRS (Toyota from FY2021) joins both into one series
 */

/** flow: duration in the reporting currency (income and cash flow statements); instant: balance sheet; perShare: currency/shares; perShareInstant: currency/shares at a balance date (NAV per share); shares: share counts */
export type FieldKind = 'flow' | 'instant' | 'perShare' | 'perShareInstant' | 'shares';
/**
 * largest: the tags are one total and its parts (total revenue and the contract revenue inside it), so the order of the list
 * cannot tell them apart: per period the latest filing wins and inside one filing the largest amount, see taxonomySeries
 * total: with `largest`, the tag that is the total; inside one filing it wins over a larger amount of another tag when the filer's
 * newest annual period carries it and it is at least TOTAL_FLOOR (companyfacts.ts) of that amount
 */
export type FieldDef = { kind: FieldKind; tags: string[]; ifrs?: string[]; abs?: boolean; largest?: boolean; total?: string };

/** The SEC unit of each kind in the reporting currency: values are stored in that unit with scale 1 (no thousands or millions) */
export function kindUnit(kind: FieldKind, currency = 'USD'): string {
  return kind === 'shares' ? 'shares' : kind === 'perShare' || kind === 'perShareInstant' ? `${currency}/shares` : currency;
}

/** Lease income: the revenue of a lessor (Camden, American Tower), a side line of a bank (Fifth Third: 85M of about 9B a year) */
export const LEASE_REVENUE_TAGS = ['OperatingLeaseLeaseIncome', 'OperatingLeasesIncomeStatementLeaseRevenue'];
/** Interest and dividend income as the operating income line: the filer is a bank, its revenue is never its lease income */
export const BANK_INCOME_TAG = 'InterestAndDividendIncomeOperating';

/** The revenue tags for one companyfacts document: `tags` without LEASE_REVENUE_TAGS when the filer tags BANK_INCOME_TAG */
export function revenueTagsOf(tags: string[], facts: Record<string, any>): string[] {
  const units = facts?.facts?.['us-gaap']?.[BANK_INCOME_TAG]?.units ?? {};
  const bank = Object.keys(units).some((unit) => Array.isArray(units[unit]) && units[unit].length > 0);
  return bank ? tags.filter((tag) => LEASE_REVENUE_TAGS.indexOf(tag) < 0) : tags;
}

// lists shared with the annual rows of update-data.ts (buildAnnualRows): same tags, same order
export const TAGS = {
  // the lease tags last, and never for a bank (revenueTagsOf)
  revenue: ['RegulatedAndUnregulatedOperatingRevenue', 'RevenueFromContractWithCustomerExcludingAssessedTax','Revenues', 'SalesRevenueNet', 'RevenueFromContractWithCustomerIncludingAssessedTax', 'SalesRevenueGoodsNet', 'SalesRevenueServicesNet', ...LEASE_REVENUE_TAGS],
  costOfRevenue: ['CostOfRevenue', 'CostOfGoodsAndServicesSold', 'CostOfGoodsSold'],
  grossProfit: ['GrossProfit'],
  operatingIncome: ['OperatingIncomeLoss'],
  // attributable to the parent; a filer that tags only the line after preferred dividends (Booking, Viatris, Thermo Fisher until
  // 2020) has that one before the total with noncontrolling interests
  netIncome: ['NetIncomeLoss', 'NetIncomeLossAvailableToCommonStockholdersBasic', 'ProfitLoss', 'NetIncomeLossAvailableToCommonStockholdersDiluted'],
  da: ['DepreciationDepletionAndAmortization', 'DepreciationAndAmortization', 'DepreciationAmortizationAndAccretionNet', 'DepreciationAmortizationAndOther'],
  ocf: ['NetCashProvidedByUsedInOperatingActivities', 'NetCashProvidedByUsedInOperatingActivitiesContinuingOperations'],
  capex: ['PaymentsToAcquirePropertyPlantAndEquipment', 'PaymentsToAcquireProductiveAssets', 'PaymentsForCapitalImprovements'],
  dividends: ['PaymentsOfDividends', 'PaymentsOfDividendsCommonStock'],
  pretax: ['IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest', 'IncomeLossFromContinuingOperationsBeforeIncomeTaxesMinorityInterestAndIncomeLossFromEquityMethodInvestments'],
  tax: ['IncomeTaxExpenseBenefit'],
  assets: ['Assets'],
  currentAssets: ['AssetsCurrent'],
  currentLiabilities: ['LiabilitiesCurrent'],
  cash: ['CashAndCashEquivalentsAtCarryingValue', 'CashCashEquivalentsAndShortTermInvestments', 'CashAndCashEquivalentsAtCarryingValueIncludingRestrictedCash'],
  shortInvestments: ['MarketableSecuritiesCurrent', 'ShortTermInvestments', 'AvailableForSaleSecuritiesDebtSecuritiesCurrent'],
  longInvestments: ['MarketableSecuritiesNoncurrent', 'AvailableForSaleSecuritiesDebtSecuritiesNoncurrent', 'LongTermInvestments'],
  receivables: ['AccountsReceivableNetCurrent', 'ReceivablesNetCurrent'],
  debtCombined: ['DebtLongtermAndShorttermCombinedAmount'],
  debtNoncurrent: ['LongTermDebtNoncurrent', 'LongTermDebtAndCapitalLeaseObligations'],
  debtCurrent: ['LongTermDebtCurrent', 'DebtCurrent', 'LongTermDebtAndCapitalLeaseObligationsCurrent'],
  debtTotalFallback: ['LongTermDebt'],
  commercialPaper: ['CommercialPaper', 'ShortTermBorrowings'],
  equity: ['StockholdersEquity', 'StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest'],
};

/** Fields stored per period in meta.json `fundamentals.sec` (the order of this table is the order of the stored keys) */
export const SEC_FIELDS: Record<string, FieldDef> = {
  // income statement
  // total revenue: a REIT tags Revenues and, beside it, the small part that is contract revenue (American Tower: 2.8B and 0.2B a
  // quarter), or only its rental income and the contract part (Camden: 381M and 4M); a utility tags
  // RegulatedAndUnregulatedOperatingRevenue and the contract note; banks tag quarters with the last tag and never get the lease
  // tags (parseCompanyFacts reads them through revenueTagsOf)
  revenue: { kind: 'flow', largest: true, total: 'Revenues', tags: [...TAGS.revenue, 'RevenuesNetOfInterestExpense'], ifrs: ['Revenue', 'RevenueFromContractsWithCustomers', 'RevenueFromSaleOfGoods'] },
  costOfRevenue: { kind: 'flow', tags: TAGS.costOfRevenue, ifrs: ['CostOfSales'] },
  grossProfit: { kind: 'flow', tags: TAGS.grossProfit, ifrs: ['GrossProfit'] }, // else revenue - cost of revenue
  operatingExpenses: { kind: 'flow', tags: ['OperatingExpenses'], ifrs: ['OperatingExpenseExcludingCostOfSales'] },
  operatingIncome: { kind: 'flow', tags: TAGS.operatingIncome, ifrs: ['ProfitLossFromOperatingActivities'] },
  da: { kind: 'flow', tags: TAGS.da, ifrs: ['DepreciationAndAmortisationExpense', 'AdjustmentsForDepreciationAndAmortisationExpense'] }, // else Depreciation + AmortizationOfIntangibleAssets
  interestExpense: { kind: 'flow', tags: ['InterestExpense', 'InterestExpenseNonoperating', 'InterestAndDebtExpense', 'InterestExpenseDebt', 'InterestExpenseOperating'], ifrs: ['InterestExpense', 'FinanceCosts'], abs: true },
  otherIncome: { kind: 'flow', tags: ['NonoperatingIncomeExpense', 'OtherNonoperatingIncomeExpense'] },
  pretaxIncome: { kind: 'flow', tags: TAGS.pretax, ifrs: ['ProfitLossBeforeTax'] },
  incomeTax: { kind: 'flow', tags: TAGS.tax, ifrs: ['IncomeTaxExpenseContinuingOperations'] },
  netIncome: { kind: 'flow', tags: TAGS.netIncome, ifrs: ['ProfitLossAttributableToOwnersOfParent', 'ProfitLoss'] },
  epsBasic: { kind: 'perShare', tags: ['EarningsPerShareBasic', 'EarningsPerShareBasicAndDiluted'], ifrs: ['BasicEarningsLossPerShare'] },
  epsDiluted: { kind: 'perShare', tags: ['EarningsPerShareDiluted', 'EarningsPerShareBasicAndDiluted'], ifrs: ['DilutedEarningsLossPerShare'] },
  sharesBasic: { kind: 'shares', tags: ['WeightedAverageNumberOfSharesOutstandingBasic', 'WeightedAverageNumberOfShareOutstandingBasicAndDiluted'], ifrs: ['WeightedAverageShares'] },
  sharesDiluted: { kind: 'shares', tags: ['WeightedAverageNumberOfDilutedSharesOutstanding', 'WeightedAverageNumberOfShareOutstandingBasicAndDiluted'], ifrs: ['AdjustedWeightedAverageShares'] },
  // cash flow statement (amounts paid are stored as positive numbers)
  cfo: { kind: 'flow', tags: TAGS.ocf, ifrs: ['CashFlowsFromUsedInOperatingActivities'] },
  capex: { kind: 'flow', tags: TAGS.capex, ifrs: ['PurchaseOfPropertyPlantAndEquipmentClassifiedAsInvestingActivities', 'PurchaseOfPropertyPlantAndEquipment', 'PurchaseOfPropertyPlantAndEquipmentIntangibleAssetsOtherThanGoodwillInvestmentPropertyAndOtherNoncurrentAssets'], abs: true },
  cfi: { kind: 'flow', tags: ['NetCashProvidedByUsedInInvestingActivities', 'NetCashProvidedByUsedInInvestingActivitiesContinuingOperations'], ifrs: ['CashFlowsFromUsedInInvestingActivities'] },
  buybacks: { kind: 'flow', tags: ['PaymentsForRepurchaseOfCommonStock'], ifrs: ['PaymentsToAcquireOrRedeemEntitysShares', 'PurchaseOfTreasuryShares'], abs: true },
  dividendsPaid: { kind: 'flow', tags: TAGS.dividends, ifrs: ['DividendsPaidToEquityHoldersOfParentClassifiedAsFinancingActivities', 'DividendsPaidClassifiedAsFinancingActivities', 'DividendsPaid'], abs: true },
  debtIssued: { kind: 'flow', tags: ['ProceedsFromIssuanceOfLongTermDebt', 'ProceedsFromIssuanceOfDebt', 'ProceedsFromIssuanceOfLongTermDebtAndCapitalSecuritiesNet', 'ProceedsFromIssuanceOfSeniorLongTermDebt', 'ProceedsFromIssuanceOfUnsecuredDebt'], ifrs: ['ProceedsFromBorrowingsClassifiedAsFinancingActivities', 'ProceedsFromNoncurrentBorrowings', 'ProceedsFromIssueOfBondsNotesAndDebentures'], abs: true },
  debtRepaid: { kind: 'flow', tags: ['RepaymentsOfLongTermDebt', 'RepaymentsOfDebt', 'RepaymentsOfLongTermDebtAndCapitalSecurities', 'RepaymentsOfSeniorDebt', 'RepaymentsOfUnsecuredDebt'], ifrs: ['RepaymentsOfBorrowingsClassifiedAsFinancingActivities', 'RepaymentsOfNoncurrentBorrowings', 'RepaymentsOfBondsNotesAndDebentures'], abs: true },
  cff: { kind: 'flow', tags: ['NetCashProvidedByUsedInFinancingActivities', 'NetCashProvidedByUsedInFinancingActivitiesContinuingOperations'], ifrs: ['CashFlowsFromUsedInFinancingActivities'] },
  cashChange: { kind: 'flow', tags: ['CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalentsPeriodIncreaseDecreaseIncludingExchangeRateEffect', 'CashAndCashEquivalentsPeriodIncreaseDecrease', 'CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalentsPeriodIncreaseDecreaseExcludingExchangeRateEffect'], ifrs: ['IncreaseDecreaseInCashAndCashEquivalents', 'IncreaseDecreaseInCashAndCashEquivalentsBeforeEffectOfExchangeRateChanges'] },
  // REIT lines (plan 1.7): Schedule III depreciation is annual only, gains on sale of property
  realEstateDepreciation: { kind: 'flow', tags: ['SECScheduleIIIRealEstateAccumulatedDepreciationDepreciationExpense', 'RealEstateAccumulatedDepreciationDepreciationExpense'], abs: true },
  gainOnSaleOfProperty: { kind: 'flow', tags: ['GainLossOnSaleOfProperties', 'GainsLossesOnSalesOfInvestmentRealEstate', 'GainLossOnSaleOfRealEstateInvestmentProperty', 'GainLossOnDispositionOfAssets', 'GainLossOnSaleOfPropertyPlantEquipment'] },
  // balance sheet
  cash: { kind: 'instant', tags: ['CashAndCashEquivalentsAtCarryingValue', 'Cash', 'CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents'], ifrs: ['CashAndCashEquivalents'] }, // cash and equivalents only, else cashEquivalents of HELPER_TAGS
  shortTermInvestments: { kind: 'instant', tags: [...TAGS.shortInvestments, 'OtherShortTermInvestments'], ifrs: ['CurrentInvestments'] },
  longTermInvestments: { kind: 'instant', tags: TAGS.longInvestments },
  receivables: { kind: 'instant', tags: TAGS.receivables, ifrs: ['TradeAndOtherCurrentReceivables', 'CurrentTradeReceivables', 'TradeReceivables'] },
  currentAssets: { kind: 'instant', tags: TAGS.currentAssets, ifrs: ['CurrentAssets'] },
  assets: { kind: 'instant', tags: TAGS.assets, ifrs: ['Assets'] },
  currentLiabilities: { kind: 'instant', tags: TAGS.currentLiabilities, ifrs: ['CurrentLiabilities'] },
  liabilities: { kind: 'instant', tags: ['Liabilities'], ifrs: ['Liabilities'] }, // else liabilities and equity - total equity
  longTermDebt: { kind: 'instant', tags: [...TAGS.debtNoncurrent, ...TAGS.debtTotalFallback], ifrs: ['NoncurrentPortionOfNoncurrentBorrowings', 'LongtermBorrowings'] },
  debt: { kind: 'instant', tags: [] }, // short + long-term debt without operating leases, built from the debt tags below
  retainedEarnings: { kind: 'instant', tags: ['RetainedEarningsAccumulatedDeficit'], ifrs: ['RetainedEarnings'] },
  equity: { kind: 'instant', tags: TAGS.equity, ifrs: ['EquityAttributableToOwnersOfParent', 'Equity'] },
  minorityInterest: { kind: 'instant', tags: ['MinorityInterest'], ifrs: ['NoncontrollingInterests'] },
  preferredStock: { kind: 'instant', tags: ['PreferredStockValue', 'PreferredStockValueOutstanding', 'PreferredStockIncludingAdditionalPaidInCapitalNetOfDiscount', 'PreferredStockIncludingAdditionalPaidInCapital'] }, // JPM tags the last two
  // tangible book value of banks and insurers (owner 2026-11-20): equity - preferred - goodwill - other intangibles
  goodwill: { kind: 'instant', tags: ['Goodwill'], ifrs: ['Goodwill'] },
  intangibles: { kind: 'instant', tags: ['IntangibleAssetsNetExcludingGoodwill'], ifrs: ['IntangibleAssetsOtherThanGoodwill'] }, // else finite + indefinite lived
  // net asset value per share: tagged by business development companies (ARCC, MAIN, OBDC), not by asset managers (BLK, KKR)
  navPerShare: { kind: 'perShareInstant', tags: ['NetAssetValuePerShare'] },
  // valuation inputs (valuation data audit 2026-12-05, PR 1): stored for fiscal years and TTM only, see FY_TTM_ONLY
  sbc: { kind: 'flow', tags: ['ShareBasedCompensation', 'AllocatedShareBasedCompensationExpense'], ifrs: ['AdjustmentsForSharebasedPayments', 'ExpenseFromSharebasedPaymentTransactionsWithEmployees'], abs: true },
  stockIssued: { kind: 'flow', tags: ['ProceedsFromIssuanceOfCommonStock', 'ProceedsFromStockOptionsExercised', 'ProceedsFromIssuanceOfSharesUnderIncentiveAndShareBasedCompensationPlansIncludingStockOptions'], ifrs: ['ProceedsFromIssuingShares'], abs: true },
  sbcTaxWithheld: { kind: 'flow', tags: ['PaymentsRelatedToTaxWithholdingForShareBasedCompensation'], abs: true },
  acquisitions: { kind: 'flow', tags: ['PaymentsToAcquireBusinessesNetOfCashAcquired'], abs: true },
  intangiblesPurchased: { kind: 'flow', tags: ['PaymentsToAcquireIntangibleAssets', 'PaymentsToDevelopSoftware', 'PaymentsForSoftware'], ifrs: ['PurchaseOfIntangibleAssetsClassifiedAsInvestingActivities'], abs: true },
  operatingLeaseCost: { kind: 'flow', tags: ['OperatingLeaseCost'], abs: true },
  interestPaid: { kind: 'flow', tags: ['InterestPaidNet', 'InterestPaid'], ifrs: ['InterestPaidClassifiedAsOperatingActivities', 'InterestPaidClassifiedAsFinancingActivities'], abs: true },
  realEstateImpairment: { kind: 'flow', tags: ['ImpairmentOfRealEstate'], abs: true },
  noninterestExpense: { kind: 'flow', tags: ['NoninterestExpense'] },
  netIncomeCommon: { kind: 'flow', tags: ['NetIncomeLossAvailableToCommonStockholdersBasic'] },
  operatingLeaseLiability: { kind: 'instant', tags: ['OperatingLeaseLiability'] }, // else current + noncurrent parts, see HELPER_TAGS
  financeLeaseLiability: { kind: 'instant', tags: ['FinanceLeaseLiability'], ifrs: ['LeaseLiabilities'] }, // else current + noncurrent parts
  aoci: { kind: 'instant', tags: ['AccumulatedOtherComprehensiveIncomeLossNetOfTax'] },
};

/** The 13 valuation inputs of the audit: stored in `fy`, `ttm` and `units` only, not in the 40 quarters (feed size) */
export const FY_TTM_ONLY = ['sbc', 'stockIssued', 'sbcTaxWithheld', 'acquisitions', 'intangiblesPurchased', 'operatingLeaseCost', 'interestPaid', 'realEstateImpairment', 'noninterestExpense', 'netIncomeCommon', 'operatingLeaseLiability', 'financeLeaseLiability', 'aoci'];

/** Tags read only to build or check a stored field (us-gaap) */
export const HELPER_TAGS = {
  depreciation: ['Depreciation'],
  amortization: ['AmortizationOfIntangibleAssets'],
  cashAndShortTerm: ['CashCashEquivalentsAndShortTermInvestments'],
  // the whole cash of some filers (Interparfums since 2023), a part of it for others (Hovnanian: 12M of 339M): it is the cash of a
  // date only when it equals the cash total of the cash flow statement at that date
  cashEquivalents: ['CashEquivalentsAtCarryingValue'],
  cashFlowTotal: ['CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalentsIncludingDisposalGroupAndDiscontinuedOperations'],
  liabilitiesAndEquity: ['LiabilitiesAndStockholdersEquity'],
  equityTotal: ['StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest'],
  debtCombined: TAGS.debtCombined,
  debtNoncurrent: TAGS.debtNoncurrent,
  debtCurrent: TAGS.debtCurrent,
  debtTotalFallback: TAGS.debtTotalFallback,
  commercialPaper: TAGS.commercialPaper,
  // only for a period without any of the debt tags above (REITs such as O report notes and mortgages): their sum is the debt
  notesPayable: ['NotesPayable', 'SeniorNotes', 'UnsecuredDebt'],
  securedDebt: ['SecuredDebt'],
  lineOfCredit: ['LineOfCredit'],
  // intangibles for a period without IntangibleAssetsNetExcludingGoodwill (JPM tags the two parts)
  intangiblesFinite: ['FiniteLivedIntangibleAssetsNet'],
  intangiblesIndefinite: ['IndefiniteLivedIntangibleAssetsExcludingGoodwill'],
  // lease liabilities of a filer that tags only the parts, and the debt tag that already includes finance leases
  operatingLeaseCurrent: ['OperatingLeaseLiabilityCurrent'],
  operatingLeaseNoncurrent: ['OperatingLeaseLiabilityNoncurrent'],
  financeLeaseCurrent: ['FinanceLeaseLiabilityCurrent'],
  financeLeaseNoncurrent: ['FinanceLeaseLiabilityNoncurrent'],
  debtWithLeases: ['LongTermDebtAndCapitalLeaseObligations'],
  debtNoncurrentOnly: ['LongTermDebtNoncurrent'], // when it has a fact, the debt line is not the one that includes leases
};

/** Helper keys whose facts are debt lines: a filer with no nonzero fact of them (nor of longTermDebt) is debt-free, see DEBT_PRESENCE_TAGS */
export const DEBT_HELPER_KEYS = ['debtCombined', 'debtNoncurrent', 'debtCurrent', 'debtTotalFallback', 'commercialPaper', 'notesPayable', 'securedDebt', 'lineOfCredit', 'borrowings', 'borrowingsNoncurrent', 'borrowingsCurrentCombined', 'borrowingsCurrentPortion', 'borrowingsShortTerm', 'bondsNoncurrent', 'bondsCurrent'];

/**
 * Debt tags read only as evidence that an issuer has debt (owner answer N13): a filer with no nonzero fact of these, of
 * DEBT_HELPER_KEYS and of longTermDebt in any filing and any unit is debt-free and gets debt 0 at every period (EV, EV/EBITDA and
 * net debt to EBITDA then have a value). A fact of 0 is no evidence, nor is one whose period ended more than DEBT_EVIDENCE_YEARS
 * before the latest fiscal year end (Arista repaid its pre-IPO notes in 2014 and has tagged no debt since). A filer that tags
 * debt at recent dates keeps debt null at a date without a debt fact
 */
export const DEBT_EVIDENCE_YEARS = 3;
/**
 * The us-gaap and ifrs-full evidence tags of DEBT_PRESENCE_TAGS
 */
export const DEBT_PRESENCE_TAGS: Record<string, string[]> = {
  'us-gaap': ['ConvertibleNotesPayable', 'ConvertibleNotesPayableCurrent', 'ConvertibleDebtNoncurrent', 'ConvertibleDebtCurrent', 'LongTermNotesPayable', 'NotesPayableCurrent', 'OtherLongTermDebtNoncurrent', 'OtherLongTermDebt', 'SeniorLongTermNotes', 'LongTermLineOfCredit', 'LinesOfCreditCurrent', 'ShortTermBankLoansAndNotesPayable', 'DebtInstrumentCarryingAmount', 'DebtInstrumentFaceAmount', 'InterestExpenseDebt'],
  'ifrs-full': ['NoncurrentPortionOfNoncurrentBondsIssued', 'CurrentPortionOfNoncurrentBondsIssued', 'NoncurrentPortionOfNoncurrentLoansReceived', 'CurrentPortionOfNoncurrentLoansReceived', 'BankBorrowingsUndiscountedCashFlows'],
};

/**
 * ifrs-full helpers: the same keys where IFRS has a synonym, plus the IFRS borrowings lines. IFRS debt = Borrowings (total), else
 * non-current borrowings + current borrowings (the combined current line, else the current portion + short-term borrowings) +
 * bonds issued (non-current and current); lease liabilities stay out, like operating leases in US GAAP
 */
export const HELPER_IFRS: Record<string, string[]> = {
  depreciation: ['DepreciationExpense', 'DepreciationPropertyPlantAndEquipmentIncludingRightofuseAssets', 'DepreciationPropertyPlantAndEquipment'],
  amortization: ['AmortisationExpense', 'AmortisationIntangibleAssetsOtherThanGoodwill'],
  liabilitiesAndEquity: ['EquityAndLiabilities'],
  equityTotal: ['Equity'],
  borrowings: ['Borrowings'],
  borrowingsNoncurrent: ['NoncurrentPortionOfNoncurrentBorrowings', 'LongtermBorrowings'],
  borrowingsCurrentCombined: ['CurrentBorrowingsAndCurrentPortionOfNoncurrentBorrowings'],
  borrowingsCurrentPortion: ['CurrentPortionOfNoncurrentBorrowings', 'CurrentPortionOfLongtermBorrowings'],
  borrowingsShortTerm: ['ShorttermBorrowings'],
  bondsNoncurrent: ['NoncurrentPortionOfNoncurrentBondsIssued'],
  bondsCurrent: ['CurrentBondsIssuedAndCurrentPortionOfNoncurrentBondsIssued'],
  financeLeaseCurrent: ['CurrentLeaseLiabilities'],
  financeLeaseNoncurrent: ['NoncurrentLeaseLiabilities'],
};
