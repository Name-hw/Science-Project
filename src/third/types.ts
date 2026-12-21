import { vec2 } from "linearly";

// 원소
export type ElementSymbol =
    | 'H' | 'He'
    | 'Li' | 'Be' | 'B' | 'C' | 'N' | 'O' | 'F' | 'Ne'
    | 'Na' | 'Mg' | 'Al' | 'Si' | 'P' | 'S' | 'Cl' | 'Ar'
    | 'K' | 'Ca';

export interface ElementData {
    atomicNumber: number;
    outermostElectronCount: number;
    valenceElectronCount: number;
}

// 전체 화학 상태
export interface ChemistryState {
    compounds: Compound[];
    atoms: Atom[];
    bonds: Bond[];
}

// 원자
export interface Atom {
    id: number;
    symbol: ElementSymbol;
    position: vec2;
    charge: number;
}

// 화학 결합 (공유 결합과 이온 결합 모두 포함)
export type Bond = CovalentBond | IonicBond;
export interface CovalentBond {
    id: number;
    type: "covalent";
    atomA: number;
    atomB: number;
    order: 1 | 2 | 3;
}
export interface IonicBond {
    id: number;
    type: "ionic";
    atomA: number;
    atomB: number;
}

// 화합물 (이온 결합 표시를 위해 만듦)
export interface Compound {
    id: number;
    atomIds: number[];
}

// 전자점 배치 방향
export type Direction = "top" | "bottom" | "left" | "right";
export const DirectionVectors: Record<Direction, vec2> = {
    top: [0, -1],
    bottom: [0, 1],
    left: [-1, 0],
    right: [1, 0],
};
export const directions: Direction[] = ["top", "right", "bottom", "left"];

// 방향별 전자 수
export type ValenceElectronCount = 0 | 1 | 2;
export type ValenceElectronState = Record<Direction, ValenceElectronCount>;

// AABB
export type AABB = {
    min: vec2,
    max: vec2
}