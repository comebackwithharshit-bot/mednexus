/**
 * MEDNEXUS Core Domain Models
 * Pure, framework-agnostic TypeScript types for healthcare supply-chain intelligence.
 * All data in this phase represents simulated supply-chain state.
 */

export type FacilityId = string;
export type MedicineId = string;
export type BatchId = string;
export type TransferId = string;

export type StorageRequirement = "ambient" | "refrigerated" | "controlled";

export type MedicineUnit =
  | "vial"
  | "ampoule"
  | "tablet"
  | "bottle"
  | "bag"
  | "unit";

export type CriticalityTier = "life_saving" | "essential" | "standard";

export interface FacilityCoordinate {
  readonly svgX: number;
  readonly svgY: number;
  readonly simulatedLat: number;
  readonly simulatedLng: number;
}

export interface FacilityContact {
  readonly pharmacyDeskPhone: string;
  readonly coordinatorName: string;
  readonly extension: string;
}

export interface HospitalFacility {
  readonly id: FacilityId;
  readonly code: string;
  readonly name: string;
  readonly zone: string;
  readonly coordinates: FacilityCoordinate;
  readonly storageCapabilities: readonly StorageRequirement[];
  readonly contact: FacilityContact;
  readonly isSimulated: true;
}

export interface MedicineDefinition {
  readonly id: MedicineId;
  readonly skuCode: string;
  readonly name: string;
  readonly genericName: string;
  readonly strength: string;
  readonly formulation: string;
  readonly unit: MedicineUnit;
  readonly storageRequirement: StorageRequirement;
  readonly criticalityTier: CriticalityTier;
  readonly category?: string;
  readonly minShelfLifeDaysForTransfer: number;
  readonly isSimulated: true;
}

export type BatchStatus = "usable" | "quarantined" | "expired";

export interface InventoryBatch {
  readonly id: BatchId;
  readonly facilityId: FacilityId;
  readonly medicineId: MedicineId;
  readonly lotNumber: string;
  readonly quantity: number;
  readonly reservedQuantity: number;
  readonly expiryDateIso: string;
  readonly storageType: StorageRequirement;
  readonly status: BatchStatus;
  readonly receivedAtIso: string;
  readonly sourceTransferId?: TransferId;
  readonly isSimulated: true;
}

export interface DailyConsumptionPoint {
  readonly dateIso: string;
  readonly unitsConsumed: number;
}

export interface HistoricalConsumption {
  readonly facilityId: FacilityId;
  readonly medicineId: MedicineId;
  readonly lookbackDays: number;
  readonly dailyRecords: readonly DailyConsumptionPoint[];
  readonly isSimulated: true;
}

export interface FacilityMedicinePolicy {
  readonly facilityId: FacilityId;
  readonly medicineId: MedicineId;
  readonly safetyStockUnits: number;
  readonly immediateRequirementUnits: number;
  readonly supplierLeadTimeDays: number;
  readonly planningPeriodDays: number;
  readonly isSimulated: true;
}

export interface BatchAllocation {
  readonly batchId: BatchId;
  readonly lotNumber: string;
  readonly expiryDateIso: string;
  readonly units: number;
}

export interface InventoryReservation {
  readonly id: string;
  readonly transferId: TransferId;
  readonly facilityId: FacilityId;
  readonly medicineId: MedicineId;
  readonly reservedUnits: number;
  readonly batchAllocations: readonly BatchAllocation[];
  readonly createdAtIso: string;
  readonly active: boolean;
  readonly isSimulated: true;
}

export type IncomingShipmentConfidence = "confirmed" | "uncertain";

export type IncomingShipmentStatus =
  | "scheduled"
  | "in_transit"
  | "delayed"
  | "received";

export interface IncomingShipment {
  readonly id: string;
  readonly facilityId: FacilityId;
  readonly medicineId: MedicineId;
  readonly supplierName: string;
  readonly quantity: number;
  readonly expectedArrivalIso: string;
  readonly confidence: IncomingShipmentConfidence;
  readonly status: IncomingShipmentStatus;
  readonly isSimulated: true;
}

export interface SimulatedTransportEstimate {
  readonly fromFacilityId: FacilityId;
  readonly toFacilityId: FacilityId;
  readonly simulatedTransitMinutes: number;
  readonly approvalAndPrepMinutes: number;
  readonly distanceKm: number;
  readonly disclaimer: string;
  readonly isSimulated: true;
}

export type StockoutRiskSeverity =
  | "critical"
  | "high"
  | "moderate"
  | "low"
  | "none";

export interface StockoutRiskAssessment {
  readonly facilityId: FacilityId;
  readonly medicineId: MedicineId;
  readonly evaluatedAtIso: string;
  readonly horizonHours: number;
  readonly totalPhysicalUnits: number;
  readonly usableTotalUnits: number;
  readonly reservedUnits: number;
  readonly usableUnreservedUnits: number;
  readonly expiredExcludedUnits: number;
  readonly quarantinedExcludedUnits: number;
  readonly averageDailyConsumption: number;
  readonly consumptionHistoryDays: number;
  readonly hasConsumptionHistory: boolean;
  readonly estimatedHoursUntilStockout: number | null;
  readonly estimatedDaysUntilStockout: number | null;
  readonly projectedDemandOverHorizon: number;
  readonly projectedShortageUnits: number;
  readonly immediateRequirementUnits: number;
  readonly immediateDeficitUnits: number;
  readonly confirmedIncomingUnits: number;
  readonly uncertainIncomingUnits: number;
  readonly postConfirmedReplenishmentBalance: number;
  readonly severity: StockoutRiskSeverity;
  readonly assumptions: readonly string[];
  readonly isSimulated: true;
}

export type ExpiryRiskClassification =
  | "expired"
  | "critical_expiry"
  | "near_expiry"
  | "watch"
  | "healthy";

export interface BatchExpiryAnalysis {
  readonly batchId: BatchId;
  readonly lotNumber: string;
  readonly facilityId: FacilityId;
  readonly medicineId: MedicineId;
  readonly expiryDateIso: string;
  readonly daysRemaining: number;
  readonly totalQuantity: number;
  readonly unreservedQuantity: number;
  readonly status: BatchStatus;
  readonly excludedFromUse: boolean;
  readonly exclusionReason: string | null;
  readonly riskClassification: ExpiryRiskClassification;
  readonly eligibleForPreventiveRedistribution: boolean;
}

export interface MedicineExpiryReport {
  readonly facilityId: FacilityId;
  readonly medicineId: MedicineId;
  readonly evaluatedAtIso: string;
  readonly fefoBatches: readonly BatchExpiryAnalysis[];
  readonly excludedBatches: readonly BatchExpiryAnalysis[];
  readonly usableUnreservedUnits: number;
  readonly expiredExcludedUnits: number;
  readonly quarantinedExcludedUnits: number;
  readonly nearExpiryUnreservedUnits: number;
  readonly averageDailyConsumption: number;
  readonly estimatedUnitsExpiringBeforeConsumption: number;
  readonly preventiveRedistributionEligibleUnits: number;
  readonly preventiveRedistributionRecommended: boolean;
  readonly assumptions: readonly string[];
  readonly isSimulated: true;
}

export type DonorFulfillmentTier = "full" | "partial" | "ineligible";

export interface DonorConstraintCheck {
  readonly constraint: string;
  readonly passed: boolean;
  readonly detail: string;
}

export interface DonorCandidateEvaluation {
  readonly donorFacility: HospitalFacility;
  readonly recipientFacilityId: FacilityId;
  readonly medicineId: MedicineId;
  readonly compatibleMedicine: boolean;
  readonly compatibleStorage: boolean;
  readonly usableUnreservedUnits: number;
  readonly safetyStockUnits: number;
  readonly eligibleTransferableUnits: number;
  readonly recommendedTransferUnits: number;
  readonly postTransferDonorRemainingUnreserved: number;
  readonly postTransferRemainingSurplusAboveSafety: number;
  readonly simulatedTransitMinutes: number | null;
  readonly approvalAndPrepMinutes: number | null;
  readonly totalSimulatedArrivalMinutes: number | null;
  readonly deadlineMarginMinutes: number | null;
  readonly fulfillmentTier: DonorFulfillmentTier;
  readonly eligible: boolean;
  readonly rank: number | null;
  readonly constraintChecks: readonly DonorConstraintCheck[];
  readonly recommendationReasons: readonly string[];
  readonly rejectionReasons: readonly string[];
  readonly isSimulatedEta: true;
}

export interface RedistributionEvaluationResult {
  readonly evaluatedAtIso: string;
  readonly recipientFacilityId: FacilityId;
  readonly medicine: MedicineDefinition;
  readonly requiredUnits: number;
  readonly deliveryDeadlineMinutes: number;
  readonly recommendedDonor: DonorCandidateEvaluation | null;
  readonly rankedCandidates: readonly DonorCandidateEvaluation[];
  readonly partialFulfillmentPossible: boolean;
  readonly maxSingleDonorUnits: number;
  readonly combinedEligibleUnitsWithinDeadline: number;
  readonly isSimulated: true;
}

export interface ProcurementCalculationBreakdown {
  readonly forecastDailyDemand: number;
  readonly planningPeriodDays: number;
  readonly leadTimeDays: number;
  readonly demandDuringPlanningAndLeadTime: number;
  readonly safetyStockUnits: number;
  readonly grossTargetStockUnits: number;
  readonly usableUnreservedUnits: number;
  readonly confirmedIncomingUnits: number;
  readonly approvedInboundTransferUnits: number;
  readonly effectiveAvailablePosition: number;
  readonly netOrderUnits: number;
}

export interface ProcurementRecommendation {
  readonly facilityId: FacilityId;
  readonly medicineId: MedicineId;
  readonly evaluatedAtIso: string;
  readonly recommendedOrderUnits: number;
  readonly actionRequired: boolean;
  readonly breakdown: ProcurementCalculationBreakdown;
  readonly assumptions: readonly string[];
  readonly isSimulated: true;
}

export type TransferStatus =
  | "PROPOSED"
  | "APPROVED"
  | "RESERVED"
  | "DISPATCHED"
  | "RECEIVED"
  | "RECONCILED"
  | "REJECTED"
  | "CANCELLED";

export interface TransferProposal {
  readonly id: TransferId;
  readonly medicineId: MedicineId;
  readonly fromFacilityId: FacilityId;
  readonly toFacilityId: FacilityId;
  readonly requestedUnits: number;
  readonly status: TransferStatus;
  readonly proposedAtIso: string;
  readonly proposedBy: string;
  readonly approvedBy: string | null;
  readonly approvedAtIso: string | null;
  readonly reservedAtIso: string | null;
  readonly dispatchedAtIso: string | null;
  readonly receivedAtIso: string | null;
  readonly reconciledAtIso: string | null;
  readonly closedBy: string | null;
  readonly closedAtIso: string | null;
  readonly closureReason: string | null;
  readonly batchAllocations: readonly BatchAllocation[];
  readonly simulatedEtaMinutes: number | null;
  readonly isSimulated: true;
}

export type AuditAction =
  | "TRANSFER_PROPOSED"
  | "TRANSFER_APPROVED"
  | "STOCK_RESERVED"
  | "TRANSFER_DISPATCHED"
  | "TRANSFER_RECEIVED"
  | "INVENTORY_RECONCILED"
  | "TRANSFER_REJECTED"
  | "TRANSFER_CANCELLED"
  | "MEDICINE_ADDED"
  | "STOCK_RECEIVED";

export interface AuditEvent {
  readonly id: string;
  readonly timestampIso: string;
  readonly actor: string;
  readonly action: AuditAction;
  readonly transferId: TransferId;
  readonly fromStatus: TransferStatus | null;
  readonly toStatus: TransferStatus;
  readonly medicineId: MedicineId;
  readonly units: number;
  readonly note: string;
  readonly isSimulated: true;
}

export interface DecisionConstraintSummary {
  readonly label: string;
  readonly status: "satisfied" | "warning" | "violated";
  readonly detail: string;
}

export interface DecisionAlternativeSummary {
  readonly facilityId: FacilityId;
  readonly facilityName: string;
  readonly eligibleTransferableUnits: number;
  readonly simulatedArrivalMinutes: number | null;
  readonly fulfillmentTier: DonorFulfillmentTier;
  readonly summary: string;
}

export interface DecisionContext {
  readonly generatedAtIso: string;
  readonly affectedFacility: {
    readonly id: FacilityId;
    readonly code: string;
    readonly name: string;
  };
  readonly medicine: {
    readonly id: MedicineId;
    readonly skuCode: string;
    readonly name: string;
    readonly strength: string;
    readonly formulation: string;
    readonly unit: MedicineUnit;
  };
  readonly usableUnreservedUnits: number;
  readonly immediateRequirementUnits: number;
  readonly deficitUnits: number;
  readonly deliveryDeadlineMinutes: number;
  readonly shortageReason: string;
  readonly recommendedDonor: {
    readonly facilityId: FacilityId;
    readonly facilityName: string;
    readonly eligibleTransferableUnits: number;
    readonly recommendedTransferUnits: number;
    readonly postTransferRemainingSurplus: number;
    readonly safetyStockProtectedUnits: number;
    readonly simulatedTransitMinutes: number | null;
    readonly totalSimulatedArrivalMinutes: number | null;
  } | null;
  readonly alternatives: readonly DecisionAlternativeSummary[];
  readonly constraintEvaluations: readonly DecisionConstraintSummary[];
  readonly estimatedArrivalMinutes: number | null;
  readonly approvalRequired: boolean;
  readonly recommendedNextAction: string;
  readonly deterministicExplanation: string;
  readonly isSimulated: true;
}

export interface SimulationNetworkState {
  readonly simulationClockIso: string;
  readonly simulationLabel: string;
  readonly facilities: readonly HospitalFacility[];
  readonly medicines: readonly MedicineDefinition[];
  readonly batches: readonly InventoryBatch[];
  readonly policies: readonly FacilityMedicinePolicy[];
  readonly consumptionHistories: readonly HistoricalConsumption[];
  readonly incomingShipments: readonly IncomingShipment[];
  readonly transportEstimates: readonly SimulatedTransportEstimate[];
  readonly reservations: readonly InventoryReservation[];
  readonly transfers: readonly TransferProposal[];
  readonly auditEvents: readonly AuditEvent[];
  readonly isSimulated: true;
}
