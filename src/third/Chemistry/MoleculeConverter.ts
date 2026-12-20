import { ChemistryState } from "../types";
import { getNextId, layoutCompound } from "../utils";
import { ElementTable } from "../ElementTable";

type ElementSymbol = keyof typeof ElementTable;

interface SDFAtom {
    symbol: ElementSymbol;
    x: number;
    y: number;
    charge: number;
}

interface SDFBond {
    atomAIndex: number;
    atomBIndex: number;
    order: 1 | 2 | 3;
}

interface ParsedMolBlock {
    atoms: SDFAtom[];
    bonds: SDFBond[];
}

const CHARGE_CODE_MAP: Record<number, number> = {
    0: 0,
    1: 3,
    2: 2,
    3: 1,
    5: -1,
    6: -2,
    7: -3,
};

// --------------------------------------------------
// 1. MolBlock 파싱
// --------------------------------------------------

function parseMolBlock(molBlock: string): ParsedMolBlock {
    const lines = molBlock
        .replace(/^\uFEFF/, "")
        .replace(/\r\n?/g, "\n")
        .split("\n");

    const endIndex = lines.findIndex(
        line => line.trim() === "M  END"
    );

    if (endIndex === -1) {
        throw new Error("MolBlock에 M  END가 없습니다.");
    }

    // V2000 / V3000 확인
    const countsLine = lines[3];

    if (!countsLine) {
        throw new Error("MolBlock의 헤더가 올바르지 않습니다.");
    }

    if (countsLine.includes("V3000")) {
        throw new Error("현재 V3000 형식은 지원하지 않습니다.");
    }

    if (!countsLine.includes("V2000")) {
        throw new Error("V2000 형식의 MolBlock이 아닙니다.");
    }

    const atomCount = Number(countsLine.slice(0, 3).trim());
    const bondCount = Number(countsLine.slice(3, 6).trim());

    if (
        !Number.isInteger(atomCount) ||
        !Number.isInteger(bondCount) ||
        atomCount < 1 ||
        bondCount < 0 ||
        4 + atomCount + bondCount > endIndex
    ) {
        throw new Error("원자 또는 결합 개수가 올바르지 않습니다.");
    }

    // --------------------------------------------------
    // 2. 원자 데이터 파싱
    // --------------------------------------------------

    const atoms: SDFAtom[] = [];

    for (let i = 0; i < atomCount; i++) {
        const line = lines[4 + i];

        if (!line || line.length < 34) {
            throw new Error(`원자 데이터 ${i}가 올바르지 않습니다.`);
        }

        const x = Number(line.slice(0, 10).trim());
        const y = Number(line.slice(10, 20).trim());

        const rawSymbol = line.slice(31, 34).trim();
        const elementSymbol = rawSymbol as ElementSymbol;

        const chargeCode = Number(
            line.slice(36, 39).trim() || "0"
        );

        if (!Number.isFinite(x) || !Number.isFinite(y)) {
            throw new Error(`원자 ${i}의 좌표가 올바르지 않습니다.`);
        }

        if (!(elementSymbol in ElementTable)) {
            throw new Error(`지원하지 않는 원소: ${rawSymbol}`);
        }

        if (chargeCode === 4) {
            throw new Error("라디칼 원자는 아직 지원하지 않습니다.");
        }

        const charge = CHARGE_CODE_MAP[chargeCode];

        if (charge === undefined) {
            throw new Error(`지원하지 않는 전하 코드: ${chargeCode}`);
        }

        atoms.push({
            symbol: elementSymbol,
            x,
            y,
            charge,
        });
    }

    // --------------------------------------------------
    // 3. 결합 데이터 파싱
    // --------------------------------------------------

    const bonds: SDFBond[] = [];

    const bondStart = 4 + atomCount;

    for (let i = 0; i < bondCount; i++) {
        const line = lines[bondStart + i];

        if (!line || line.length < 9) {
            throw new Error(`결합 데이터 ${i}가 올바르지 않습니다.`);
        }

        const atomAIndex = Number(line.slice(0, 3).trim()) - 1;
        const atomBIndex = Number(line.slice(3, 6).trim()) - 1;
        const order = Number(line.slice(6, 9).trim());

        if (
            !atoms[atomAIndex] ||
            !atoms[atomBIndex]
        ) {
            throw new Error(`결합 ${i}의 원자 인덱스가 올바르지 않습니다.`);
        }

        if (
            order !== 1 &&
            order !== 2 &&
            order !== 3
        ) {
            throw new Error(
                `지원하지 않는 결합 유형: ${order}`
            );
        }

        bonds.push({
            atomAIndex,
            atomBIndex,
            order,
        });
    }

    // --------------------------------------------------
    // 4. M CHG 속성 파싱
    // --------------------------------------------------

    // M CHG는 원자 블록에 기록된 전하 코드를 덮어씀.
    // 형식: M  CHG  개수  원자번호 전하 ...

    for (
        let i = bondStart + bondCount;
        i < endIndex;
        i++
    ) {
        const line = lines[i];

        if (!line.startsWith("M  CHG")) continue;

        const tokens = line.trim().split(/\s+/);
        const count = Number(tokens[2]);

        for (let j = 0; j < count; j++) {
            const atomIndex = Number(tokens[3 + j * 2]) - 1;
            const charge = Number(tokens[4 + j * 2]);

            if (
                !atoms[atomIndex] ||
                !Number.isInteger(charge)
            ) {
                throw new Error("M CHG 데이터가 올바르지 않습니다.");
            }

            atoms[atomIndex].charge = charge;
        }
    }

    return { atoms, bonds };
}

// --------------------------------------------------
// 5. ChemistryState로 변환
// --------------------------------------------------

export function molBlockToChemistryState(
    molBlock: string,
    canvasWidth: number,
    canvasHeight: number,
    formula: string
): ChemistryState {
    const parsed = parseMolBlock(molBlock);

    const { atoms: sourceAtoms, bonds: sourceBonds } = parsed;

    const xs = sourceAtoms.map(atom => atom.x);
    const ys = sourceAtoms.map(atom => atom.y);

    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);

    const sourceCenterX = (minX + maxX) / 2;
    const sourceCenterY = (minY + maxY) / 2;

    const availableWidth = Math.max(canvasWidth - 100, 1);
    const availableHeight = Math.max(canvasHeight - 100, 1);

    const scale = Math.min(
        55,
        availableWidth / Math.max(maxX - minX, 1),
        availableHeight / Math.max(maxY - minY, 1)
    );

    let nextId = getNextId(sourceAtoms.map((_, index) => ({ id: index })));

    const atoms: ChemistryState["atoms"] = sourceAtoms.map(
        (atom, _) => ({
            id: nextId++,
            symbol: atom.symbol,
            position: [
                canvasWidth / 2 + (atom.x - sourceCenterX) * scale,
                canvasHeight / 2 - (atom.y - sourceCenterY) * scale,
            ],
            charge: atom.charge,
            compoundId: nextId++
        })
    );

    const bonds: ChemistryState["bonds"] = sourceBonds.map(
        (bond, _) => ({
            id: nextId++,
            type: "covalent",
            atomA: atoms[bond.atomAIndex].id,
            atomB: atoms[bond.atomBIndex].id,
            order: bond.order,
        })
    );

    const compounds = [
        {
            id: 0,
            formula,
            atomIds: atoms.map(atom => atom.id),
        },
    ]

    const state: ChemistryState = {
        compounds,
        atoms,
        bonds,
    };;

    layoutCompound(
        state,
        compounds[0].id,
        canvasWidth,
        canvasHeight
    );

    return state;
}