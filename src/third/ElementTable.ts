import type {
    ElementData,
    ElementSymbol
} from "./types.ts";

export const ElementTable: Record<ElementSymbol, ElementData> = {
    H: { atomicNumber: 1, outermostElectronCount: 1, valenceElectronCount: 1, typicalCovalentValence: 1 },
    He: { atomicNumber: 2, outermostElectronCount: 2, valenceElectronCount: 0, typicalCovalentValence: 0 },
    Li: { atomicNumber: 3, outermostElectronCount: 1, valenceElectronCount: 1, typicalCovalentValence: 0 },
    Be: { atomicNumber: 4, outermostElectronCount: 2, valenceElectronCount: 2, typicalCovalentValence: 2 },
    B: { atomicNumber: 5, outermostElectronCount: 3, valenceElectronCount: 3, typicalCovalentValence: 3 },
    C: { atomicNumber: 6, outermostElectronCount: 4, valenceElectronCount: 4, typicalCovalentValence: 4 },
    N: { atomicNumber: 7, outermostElectronCount: 5, valenceElectronCount: 5, typicalCovalentValence: 3 },
    O: { atomicNumber: 8, outermostElectronCount: 6, valenceElectronCount: 6, typicalCovalentValence: 2 },
    F: { atomicNumber: 9, outermostElectronCount: 7, valenceElectronCount: 7, typicalCovalentValence: 1 },
    Ne: { atomicNumber: 10, outermostElectronCount: 8, valenceElectronCount: 0, typicalCovalentValence: 0 },
    Na: { atomicNumber: 11, outermostElectronCount: 1, valenceElectronCount: 1, typicalCovalentValence: 0 },
    Mg: { atomicNumber: 12, outermostElectronCount: 2, valenceElectronCount: 2, typicalCovalentValence: 0 },
    Al: { atomicNumber: 13, outermostElectronCount: 3, valenceElectronCount: 3, typicalCovalentValence: 3 },
    Si: { atomicNumber: 14, outermostElectronCount: 4, valenceElectronCount: 4, typicalCovalentValence: 4 },
    P: { atomicNumber: 15, outermostElectronCount: 5, valenceElectronCount: 5, typicalCovalentValence: 3 },
    S: { atomicNumber: 16, outermostElectronCount: 6, valenceElectronCount: 6, typicalCovalentValence: 2 },
    Cl: { atomicNumber: 17, outermostElectronCount: 7, valenceElectronCount: 7, typicalCovalentValence: 1 },
    Ar: { atomicNumber: 18, outermostElectronCount: 8, valenceElectronCount: 0, typicalCovalentValence: 0 },
    K: { atomicNumber: 19, outermostElectronCount: 1, valenceElectronCount: 1, typicalCovalentValence: 0 },
    Ca: { atomicNumber: 20, outermostElectronCount: 2, valenceElectronCount: 2, typicalCovalentValence: 0 },
};