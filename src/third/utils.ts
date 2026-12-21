import { ElementSymbol, ChemistryState, Atom, Bond, Direction, Compound, AABB } from "./types";
import { ElementTable } from "./ElementTable";
import { vec2 } from "linearly";
import { fetchCompoundMolBlockCached, searchCompounds } from "./Chemistry/PubChem/PubChemClient";
import { molBlockToChemistryState } from "./Chemistry/MoleculeConverter";
import { parseFormulaCoefficient } from "./Chemistry/FormulaParser"

// 도움될만한 함수들
export function getAtomById(state: ChemistryState, atomId: number): Atom | undefined {
    return state.atoms.find(atom => atom.id == atomId)
}

export function getBondById(state: ChemistryState, bondId: number): Bond | undefined {
    return state.bonds.find(bond => bond.id == bondId)
}

export function getCompoundById(state: ChemistryState, compoundId: number): Compound | undefined {
    return state.compounds.find(compound => compound.id == compoundId)
}

export function getCompoundByAtom(state: ChemistryState, atom: Atom): Compound | undefined {
    return state.compounds.find(compound => compound.atomIds.includes(atom.id))
}

export function getDirection(from: vec2, to: vec2): Direction {
    const dx = to[0] - from[0];
    const dy = to[1] - from[1];

    if (Math.abs(dx) > Math.abs(dy)) {
        return dx > 0 ? "right" : "left";
    }

    return dy > 0 ? "bottom" : "top";
}

export function getNextId(items: { id: number }[]): number {
    return items.reduce(
        (maxId, item) => Math.max(maxId, item.id),
        -1
    ) + 1;
}

export function getIndex(items: { id: number }[], itemId: number): number {
    return items.findIndex(item => item.id == itemId);
}

export function getLoneElectronCount(
    state: ChemistryState,
    atom: Atom
): number {
    const valence = ElementTable[atom.symbol].valenceElectronCount;

    const bondOrderSum = state.bonds.reduce((sum, bond) => {
        if (
            bond.type !== "covalent" ||
            (bond.atomA !== atom.id && bond.atomB !== atom.id)
        ) {
            return sum;
        }

        return sum + bond.order;
    }, 0);

    const nonBondingElectrons =
        valence - atom.charge - bondOrderSum;

    return Math.max(0, nonBondingElectrons);
}

export function getOccupiedDirections(state: ChemistryState, atom: Atom): Direction[] {
    const occupiedDirections = new Set<Direction>();
    const connectedBonds = getConnectedBonds(state, atom.id);

    for (const bond of connectedBonds) {
        if (bond.type !== "covalent") continue;

        const otherAtomId =
            bond.atomA === atom.id ? bond.atomB : bond.atomA;

        const otherAtom = state.atoms.find(
            a => a.id === otherAtomId
        );

        if (!otherAtom) continue;

        // 두 원자가 같은 위치에 있다면 방향을 계산하지 않음
        if (vec2.distance(atom.position, otherAtom.position) === 0) {
            continue;
        }

        occupiedDirections.add(
            getDirection(atom.position, otherAtom.position)
        );
    }

    return Array.from(occupiedDirections);
}

export function getAvailableDirections(
    occupiedDirections: Direction[]
): Direction[] {
    const allDirections: Direction[] = [
        "top",
        "bottom",
        "left",
        "right",
    ];

    return allDirections.filter(
        direction => !occupiedDirections.includes(direction)
    );
}

export function getConnectedBonds(state: ChemistryState, atomId: number) {
    return state.bonds.filter(
        bond => bond.atomA === atomId || bond.atomB === atomId
    );
}

export function getConnectedAtoms(state: ChemistryState, atomId: number) {
    const connectedAtomIds = new Set<number>();

    for (const bond of getConnectedBonds(state, atomId)) {
        connectedAtomIds.add(
            bond.atomA === atomId ? bond.atomB : bond.atomA
        );
    }

    return state.atoms.filter(
        atom => connectedAtomIds.has(atom.id)
    );
}

export function getConnectedComponent(
    state: ChemistryState,
    startAtomId: number
) {
    const visited = new Set<number>([startAtomId]);
    const queue = [startAtomId];

    while (queue.length > 0) {
        const currentId = queue.shift()!;

        for (const bond of state.bonds) {
            if (bond.type !== "covalent") continue;

            let neighborId: number | null = null;

            if (bond.atomA === currentId) {
                neighborId = bond.atomB;
            } else if (bond.atomB === currentId) {
                neighborId = bond.atomA;
            }

            if (neighborId !== null && !visited.has(neighborId)) {
                visited.add(neighborId);
                queue.push(neighborId);
            }
        }
    }

    return state.atoms.filter(atom => visited.has(atom.id));
}

export function getCompoundAtoms(
    state: ChemistryState,
    compoundId: number
): Atom[] {
    const compound = state.compounds.find(
        compound => compound.id === compoundId
    );

    if (!compound) return [];

    const atomMap = new Map<number, Atom>();

    for (const atom of state.atoms) {
        atomMap.set(atom.id, atom);
    }

    const result: Atom[] = [];

    for (const atomId of compound.atomIds) {
        const atom = atomMap.get(atomId);

        if (!atom) {
            throw new Error(
                `Compound ${compoundId}: 원자 ${atomId}를 찾을 수 없습니다.`
            );
        }

        result.push(atom);
    }

    return result;
}

export function getIonGroups(
    state: ChemistryState,
    compoundId: number
): Atom[][] {
    const compound = state.compounds.find(
        compound => compound.id === compoundId
    );

    if (!compound) return [];

    const remaining = new Set(compound.atomIds);
    const result: Atom[][] = [];

    while (remaining.size > 0) {
        const startId = remaining.values().next().value!;

        const group = getConnectedComponent(state, startId)
            .filter(atom => remaining.has(atom.id));

        for (const atom of group) {
            remaining.delete(atom.id);
        }

        const charge = group.reduce(
            (sum, atom) => sum + atom.charge,
            0
        );

        if (charge !== 0) {
            result.push(group);
        }
    }

    return result;
}

export function getCompoundFormula(
    state: ChemistryState,
    compound: Compound
): string {
    const atomIds = new Set(compound.atomIds);
    const composition = new Map<Atom["symbol"], number>();

    for (const atom of state.atoms) {
        if (!atomIds.has(atom.id)) continue;

        composition.set(
            atom.symbol,
            (composition.get(atom.symbol) ?? 0) + 1
        );
    }

    const hasCarbon = composition.has("C");

    const symbols = [...composition.keys()].sort((a, b) => {
        if (hasCarbon) {
            if (a === "C") return -1;
            if (b === "C") return 1;
            if (a === "H") return -1;
            if (b === "H") return 1;
        }

        return a.localeCompare(b);
    });

    return symbols.map(symbol => {
        const count = composition.get(symbol)!;
        return `${symbol}${count > 1 ? count : ""}`;
    }).join("");
}

export function repeatMoleculeAsCompound(
    source: ChemistryState,
    count: number,
    canvasWidth: number,
    canvasHeight: number,
    gap = 40
): ChemistryState {
    if (!Number.isSafeInteger(count) || count < 1) {
        throw new Error("분자 개수가 올바르지 않습니다.");
    }

    if (source.atoms.length === 0) {
        throw new Error("복제할 원자가 없습니다.");
    }

    const xs = source.atoms.map(atom => atom.position[0]);
    const ys = source.atoms.map(atom => atom.position[1]);

    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);

    const moleculeWidth = Math.max(maxX - minX, 1);
    const moleculeHeight = Math.max(maxY - minY, 1);

    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;

    const columns = Math.ceil(Math.sqrt(count));
    const rows = Math.ceil(count / columns);

    const result: ChemistryState = {
        atoms: [],
        bonds: [],
        compounds: [{
            id: 0,
            atomIds: []
        }]
    };

    let nextAtomId = 0;
    let nextBondId = 0;

    for (let i = 0; i < count; i++) {
        const column = i % columns;
        const row = Math.floor(i / columns);

        const offsetX =
            canvasWidth / 2 +
            (column - (columns - 1) / 2) * (moleculeWidth + gap) -
            centerX;

        const offsetY =
            canvasHeight / 2 +
            (row - (rows - 1) / 2) * (moleculeHeight + gap) -
            centerY;

        const atomIdMap = new Map<number, number>();

        // 원자 복제
        for (const atom of source.atoms) {
            const newId = nextAtomId++;

            atomIdMap.set(atom.id, newId);

            result.atoms.push({
                ...atom,
                id: newId,
                position: [
                    atom.position[0] + offsetX,
                    atom.position[1] + offsetY
                ]
            });

            result.compounds[0].atomIds.push(newId);
        }

        // 결합 복제
        for (const bond of source.bonds) {
            const atomA = atomIdMap.get(bond.atomA);
            const atomB = atomIdMap.get(bond.atomB);

            if (atomA === undefined || atomB === undefined) {
                throw new Error("결합의 원자 참조가 올바르지 않습니다.");
            }

            result.bonds.push({
                ...bond,
                id: nextBondId++,
                atomA,
                atomB
            });
        }
    }

    return result;
}

export function buildAtomicElementState(
    symbol: ElementSymbol,
    count: number,
    canvasWidth: number,
    canvasHeight: number,
    spacing = 60
): ChemistryState {
    if (!Number.isSafeInteger(count) || count < 1) {
        throw new Error("원자 개수가 올바르지 않습니다.");
    }

    const columns = Math.ceil(Math.sqrt(count));
    const rows = Math.ceil(count / columns);

    const startX = canvasWidth / 2 - (columns - 1) * spacing / 2;
    const startY = canvasHeight / 2 - (rows - 1) * spacing / 2;

    const atoms: Atom[] = [];
    const atomIds: number[] = [];

    for (let i = 0; i < count; i++) {
        const id = i;

        atoms.push({
            id,
            symbol,
            position: [
                startX + (i % columns) * spacing,
                startY + Math.floor(i / columns) * spacing
            ],
            charge: 0
        });

        atomIds.push(id);
    }

    return {
        atoms,
        bonds: [],
        compounds: [{
            id: 0,
            atomIds
        }]
    };
}

export async function createMolecule(
    state: ChemistryState,
    input: string,
    canvas: HTMLCanvasElement
): Promise<void> {
    try {
        const { coefficient, formula } =
            parseFormulaCoefficient(input);

        let nextState: ChemistryState;

        // 단원자 원소인지 확인
        if (Object.prototype.hasOwnProperty.call(ElementTable, formula)) {
            nextState = buildAtomicElementState(
                formula as ElementSymbol,
                coefficient,
                canvas.width,
                canvas.height
            );
        } else {
            const source = await buildChemistryState(
                canvas,
                formula
            );

            nextState = repeatMoleculeAsCompound(
                source,
                coefficient,
                canvas.width,
                canvas.height
            );
        }

        appendCompound(state, nextState);

    } catch (error) {
        console.error("분자 생성 실패:", error);
    }
}

export function formatIonCharge(charge: number): string {
    const superscriptDigits: Record<string, string> = {
        "1": "",
        "2": "²",
        "3": "³",
        "4": "⁴",
    };

    const magnitude = Math.abs(charge);
    const sign = charge > 0 ? "⁺" : "⁻";

    return `${superscriptDigits[String(magnitude)] ?? magnitude}${sign}`;
}

export function layoutCompound(
    state: ChemistryState,
    compoundId: number,
    canvasWidth: number,
    canvasHeight: number,
    gap = 60
): void {
    const compound = state.compounds.find(
        compound => compound.id === compoundId
    );

    if (!compound) return;

    const remaining = new Set(compound.atomIds);
    const atomMap = new Map(
        state.atoms.map(atom => [atom.id, atom])
    );

    const groups: Atom[][] = [];

    // 공유 결합을 기준으로 연결 그룹 탐색
    while (remaining.size > 0) {
        const startId = remaining.values().next().value!;

        const queue = [startId];
        const group: Atom[] = [];

        remaining.delete(startId);

        for (let i = 0; i < queue.length; i++) {
            const currentId = queue[i];
            const atom = atomMap.get(currentId);

            if (!atom) continue;

            group.push(atom);

            for (const bond of state.bonds) {
                if (bond.type !== "covalent") continue;

                const neighborId =
                    bond.atomA === currentId
                        ? bond.atomB
                        : bond.atomB === currentId
                            ? bond.atomA
                            : null;

                if (
                    neighborId !== null &&
                    remaining.has(neighborId)
                ) {
                    remaining.delete(neighborId);
                    queue.push(neighborId);
                }
            }
        }

        groups.push(group);
    }

    if (groups.length <= 1) return;

    // 그룹별 경계 계산
    const bounds = groups.map(group => {
        const xs = group.map(atom => atom.position[0]);
        const ys = group.map(atom => atom.position[1]);

        return {
            minX: Math.min(...xs),
            maxX: Math.max(...xs),
            minY: Math.min(...ys),
            maxY: Math.max(...ys),
        };
    });

    const totalWidth = bounds.reduce(
        (sum, bound) => sum + bound.maxX - bound.minX,
        0
    ) + gap * (groups.length - 1);

    // 그룹들을 화면 중앙에 수평 배치
    let cursorX = (canvasWidth - totalWidth) / 2;
    const targetCenterY = canvasHeight / 2;

    for (let i = 0; i < groups.length; i++) {
        const group = groups[i];
        const bound = bounds[i];

        const offsetX = cursorX - bound.minX;
        const offsetY =
            targetCenterY - (bound.minY + bound.maxY) / 2;

        for (const atom of group) {
            atom.position = [
                atom.position[0] + offsetX,
                atom.position[1] + offsetY,
            ];
        }

        cursorX += bound.maxX - bound.minX + gap;
    }
}

export async function buildChemistryState(
    canvas: HTMLCanvasElement,
    input: string
): Promise<ChemistryState> {
    const result = await searchCompounds(input);

    const cid = result.recommendedCid;

    if (cid === null) {
        throw new Error("화합물을 자동으로 선택할 수 없습니다.");
    }

    const molBlock = await fetchCompoundMolBlockCached(cid);

    return molBlockToChemistryState(
        molBlock,
        canvas.width,
        canvas.height,
        input
    );
}

export function getCovalentBondOrderSum(
    state: ChemistryState,
    atomId: number
): number {
    let sum = 0;

    for (const bond of state.bonds) {
        if (bond.type !== "covalent") continue;

        if (bond.atomA === atomId || bond.atomB === atomId) {
            sum += bond.order;
        }
    }

    return sum;
}

export function canFormCovalentBond(
    state: ChemistryState,
    atom: Atom
): boolean {
    const bondOrderSum = getCovalentBondOrderSum(
        state,
        atom.id
    );

    const electronCount = getLoneElectronCount(state, atom) + bondOrderSum * 2;

    const targetElectronCount = atom.symbol === "H" || atom.symbol === "He" ? 2 : 8;

    return electronCount < targetElectronCount;
}

export function appendCompound(state: ChemistryState, nextState: ChemistryState): void {
    let nextAtomId = getNextId(state.atoms);
    let nextBondId = getNextId(state.bonds);
    let nextCompoundId = getNextId(state.compounds);

    const atomIdMap = new Map<number, number>();

    // 원자 ID 재할당
    for (const atom of nextState.atoms) {
        atomIdMap.set(atom.id, nextAtomId);

        state.atoms.push({
            ...atom,
            id: nextAtomId++,
        });
    }

    // 결합 ID 및 참조 갱신
    for (const bond of nextState.bonds) {
        const atomA = atomIdMap.get(bond.atomA);
        const atomB = atomIdMap.get(bond.atomB);

        if (atomA === undefined || atomB === undefined) {
            throw new Error("결합의 원자 참조가 올바르지 않습니다.");
        }

        state.bonds.push({
            ...bond,
            id: nextBondId++,
            atomA,
            atomB,
        });
    }

    // 화합물 그룹 추가
    for (const compound of nextState.compounds) {
        state.compounds.push({
            ...compound,
            id: nextCompoundId++,
            atomIds: compound.atomIds.map(atomId => {
                const newId = atomIdMap.get(atomId);

                if (newId === undefined) {
                    throw new Error("화합물의 원자 참조가 올바르지 않습니다.");
                }

                return newId;
            }),
        });
    }
}

export async function tryCombineCompound(
    state: ChemistryState,
    compoundId: number,
    canvas: HTMLCanvasElement
): Promise<boolean> {
    const compound1 = getCompoundById(state, compoundId);
    if (!compound1) return false;

    const aabb1 = getCompoundAABB(state, compound1);
    if (!aabb1) return false;

    const compound2 = state.compounds.find(compound => {
        if (compound.id === compoundId) return false;

        const aabb2 = getCompoundAABB(state, compound);
        return aabb2 !== null && intersectsAABB(aabb1, aabb2);
    });

    if (!compound2) return false;

    const combinedCompound: Compound = {
        id: compound1.id,
        atomIds: [
            ...new Set([
                ...compound1.atomIds,
                ...compound2.atomIds
            ])
        ]
    };

    const formula = getCompoundFormula(state, combinedCompound);

    let nextState: ChemistryState;

    try {
        nextState = await buildChemistryState(canvas, formula);
    } catch (error) {
        console.error("화합물 구조 조회 실패:", error);
        return false;
    }

    // 기존 두 Compound의 원자 ID
    const removedAtomIds = new Set(combinedCompound.atomIds);

    // 기존 원자 제거
    state.atoms = state.atoms.filter(
        atom => !removedAtomIds.has(atom.id)
    );

    // 기존 원자를 참조하는 결합 제거
    state.bonds = state.bonds.filter(
        bond =>
            !removedAtomIds.has(bond.atomA) &&
            !removedAtomIds.has(bond.atomB)
    );

    // 기존 Compound 제거
    state.compounds = state.compounds.filter(
        compound =>
            compound.id !== compound1.id &&
            compound.id !== compound2.id
    );

    // 새로운 구조 추가
    appendCompound(state, nextState);

    return true;
}

export function combineCompound(
    state: ChemistryState,
    compoundId1: number,
    compoundId2: number
): Compound | undefined {
    if (compoundId1 === compoundId2) return;

    const compound1 = getCompoundById(state, compoundId1);
    const compound2 = getCompoundById(state, compoundId2);

    if (!compound1 || !compound2) return;

    const index = state.compounds.indexOf(compound2);
    if (index === -1) return;

    compound1.atomIds = [
        ...new Set([
            ...compound1.atomIds,
            ...compound2.atomIds
        ])
    ];

    state.compounds.splice(index, 1);

    return compound1;
}

// 충돌 감지 (화합물 드래그로 화학 결합 상호작용 시 필요)
export function getCompoundAABB(
    state: ChemistryState,
    compound: Compound
): AABB | null {
    const atoms = getCompoundAtoms(state, compound.id);

    if (atoms.length === 0) return null;

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    const padding = 30;

    for (const atom of atoms) {
        const [x, y] = atom.position;

        minX = Math.min(minX, x - padding);
        minY = Math.min(minY, y - padding);
        maxX = Math.max(maxX, x + padding);
        maxY = Math.max(maxY, y + padding);
    }

    return {
        min: [minX, minY],
        max: [maxX, maxY]
    };
}

export function intersectsAABB(
    a: AABB,
    b: AABB
): boolean {
    return (a.min[0] <= b.max[0] && a.max[0] >= b.min[0]) && (a.min[1] <= b.max[1] && a.max[1] >= b.min[1])
}