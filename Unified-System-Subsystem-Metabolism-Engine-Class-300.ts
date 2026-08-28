export type MetabolicResourceType =
  | 'DATA'
  | 'ENERGY'
  | 'TASK'
  | 'AUTHORITY'
  | 'SIGNAL';

export interface MetabolicResource {
  id: string;
  type: MetabolicResourceType;
  sourceSubsystemId: string;
  payload: unknown;
  rawEnergyUnits: number;
  entropyUnits: number;
  timestamp: number;
}

export interface MetabolicConversionProfile {
  id: string;
  name: string;
  inputType: MetabolicResourceType;
  outputType: MetabolicResourceType;
  efficiency: number;            // 0–1
  maxEntropyIncrease: number;    // allowed entropy drift
  validators: string[];          // IDs of Class-300 validators
}

export interface MetabolicOutput {
  id: string;
  targetSubsystemId: string;
  type: MetabolicResourceType;
  usableEnergyUnits: number;
  residualEntropyUnits: number;
  payload: unknown;
  timestamp: number;
}

export interface MetabolicWaste {
  id: string;
  sourceResourceId: string;
  entropyUnits: number;
  payload: unknown;
  timestamp: number;
  classification: 'TOXIC' | 'NEUTRAL' | 'RECOVERABLE';
}

export interface UnifiedSystemValidator {
  id: string;
  validate(input: unknown): void;
}

export interface UnifiedSystemValidatorRegistry {
  getValidator(id: string): UnifiedSystemValidator;
}

export interface UnifiedSystemWastePurgeChannel {
  enqueue(waste: MetabolicWaste): void;
}

export interface EntropyDriftValidationInput {
  subsystemId: string;
  entropyUnits: number;
}

export interface EnergyTransferValidationInput {
  sourceSubsystemId: string;
  targetSubsystemId: string;
  energyUnits: number;
}

export interface LoadBearingValidationInput {
  subsystemId: string;
  loadUnits: number;
}

export interface UnifiedSystemSubsystemEntropyDriftValidator {
  validateEntropyDrift(input: EntropyDriftValidationInput): void;
}

export interface UnifiedSystemSubsystemEnergyTransferValidator {
  validateEnergyTransfer(input: EnergyTransferValidationInput): void;
}

export interface UnifiedSystemSubsystemLoadBearingValidator {
  validateLoadBearing(input: LoadBearingValidationInput): void;
}

export class UnifiedSystemMetabolismEngineClass300 {
  private readonly conversionProfiles: Map<string, MetabolicConversionProfile>;

  constructor(
    private readonly validatorRegistry: UnifiedSystemValidatorRegistry,
    private readonly entropyDriftValidator: UnifiedSystemSubsystemEntropyDriftValidator,
    private readonly energyTransferValidator: UnifiedSystemSubsystemEnergyTransferValidator,
    private readonly loadBearingValidator: UnifiedSystemSubsystemLoadBearingValidator,
    private readonly wastePurgeChannel: UnifiedSystemWastePurgeChannel,
  ) {
    this.conversionProfiles = new Map();
  }

  registerConversionProfile(profile: MetabolicConversionProfile): void {
    this.conversionProfiles.set(profile.id, profile);
  }

  metabolize(
    resource: MetabolicResource,
    profileId: string,
    targetSubsystemId: string,
  ): { output: MetabolicOutput; waste: MetabolicWaste } {
    const profile = this.conversionProfiles.get(profileId);
    if (!profile) {
      throw new Error(`Metabolic profile not found: ${profileId}`);
    }

    this.runValidators(resource, profile);

    const usableEnergyUnits =
      resource.rawEnergyUnits * profile.efficiency;

    const residualEntropyUnits =
      resource.entropyUnits + profile.maxEntropyIncrease;

    this.energyTransferValidator.validateEnergyTransfer({
      sourceSubsystemId: resource.sourceSubsystemId,
      targetSubsystemId,
      energyUnits: usableEnergyUnits,
    });

    this.entropyDriftValidator.validateEntropyDrift({
      subsystemId: targetSubsystemId,
      entropyUnits: residualEntropyUnits,
    });

    this.loadBearingValidator.validateLoadBearing({
      subsystemId: targetSubsystemId,
      loadUnits: usableEnergyUnits,
    });

    const output: MetabolicOutput = {
      id: this.generateId(),
      targetSubsystemId,
      type: profile.outputType,
      usableEnergyUnits,
      residualEntropyUnits,
      payload: this.transformPayload(resource.payload, profile),
      timestamp: Date.now(),
    };

    const waste: MetabolicWaste = {
      id: this.generateId(),
      sourceResourceId: resource.id,
      entropyUnits: residualEntropyUnits,
      payload: this.extractWastePayload(resource.payload, profile),
      timestamp: Date.now(),
      classification: this.classifyWaste(residualEntropyUnits),
    };

    this.wastePurgeChannel.enqueue(waste);

    return { output, waste };
  }

  private runValidators(
    resource: MetabolicResource,
    profile: MetabolicConversionProfile,
  ): void {
    for (const validatorId of profile.validators) {
      const validator = this.validatorRegistry.getValidator(validatorId);
      validator.validate(resource);
    }
  }

  private transformPayload(
    payload: unknown,
    profile: MetabolicConversionProfile,
  ): unknown {
    return { profileId: profile.id, payload };
  }

  private extractWastePayload(
    payload: unknown,
    profile: MetabolicConversionProfile,
  ): unknown {
    return { profileId: profile.id, waste: payload };
  }

  private classifyWaste(entropyUnits: number): MetabolicWaste['classification'] {
    if (entropyUnits > 1000) return 'TOXIC';
    if (entropyUnits > 100) return 'RECOVERABLE';
    return 'NEUTRAL';
  }

  private generateId(): string {
    return `metabolic-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }
}
