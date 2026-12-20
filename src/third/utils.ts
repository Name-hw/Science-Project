import { ChemistryState, Atom, Bond, Direction, Compound } from "./types";
import { ElementTable } from "./ElementTable";
import { vec2 } from "linearly";

const NEIGHBOUR_ATOM_DISTANCE = 20

// 도움될만한 함수들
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

    return nonBondingElectrons;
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

export function getCompoundByAtom(state: ChemistryState, atom: Atom): Compound | undefined {
    return state.compounds.find(compound => compound.atomIds.includes(atom.id))
}

export function getNeighbourCompoundByAtoms(state: ChemistryState, compoundId: number, compoundAtoms: Atom[]): Compound | undefined {
    for (const atomA of compoundAtoms) {
        const posA = atomA.position

        for (const atomB of state.atoms) {
            const compoundB = getCompoundByAtom(state, atomB)
            if (atomA == atomB || compoundId == compoundB?.id) continue

            const posB = atomB.position
            const dst = vec2.distance(posA, posB)

            if (dst <= NEIGHBOUR_ATOM_DISTANCE) {
                return compoundB
            }
        }
    }
}

function getCovalentBondOrderSum(
    state: ChemistryState,
    atomId: number
): number {
    return getConnectedBonds(state, atomId).reduce(
        (sum, bond) =>
            sum + (bond.type === "covalent" ? bond.order : 0),
        0
    );
}

function canFormCovalentBond(
    state: ChemistryState,
    atom: Atom
): boolean {
    if (atom.charge !== 0) return false;

    const maxValence =
        ElementTable[atom.symbol].typicalCovalentValence;

    return getCovalentBondOrderSum(state, atom.id) < maxValence;
}

function hasBondBetween(
    state: ChemistryState,
    atomA: number,
    atomB: number
): boolean {
    return state.bonds.some(
        bond =>
            (bond.atomA === atomA && bond.atomB === atomB) ||
            (bond.atomA === atomB && bond.atomB === atomA)
    );
}

export function findBondableAtom(
    state: ChemistryState,
    atomA: Atom,
    sourceCompoundId: number
): Atom | null {
    if (!canFormCovalentBond(state, atomA)) return null;

    let closestAtom: Atom | null = null;
    let minDistance = NEIGHBOUR_ATOM_DISTANCE;

    for (const atomB of state.atoms) {
        const compoundB = getCompoundByAtom(state, atomB);

        if (!compoundB || compoundB.id === sourceCompoundId) continue;
        if (!canFormCovalentBond(state, atomB)) continue;
        if (hasBondBetween(state, atomA.id, atomB.id)) continue;

        const distance = vec2.distance(
            atomA.position,
            atomB.position
        );

        if (distance < minDistance) {
            minDistance = distance;
            closestAtom = atomB;
        }
    }

    return closestAtom;
}

export function combineCompound(
    state: ChemistryState,
    compoundId: number,
    compoundAtoms: Atom[]
): Bond | null {
    let bestPair: {
        atomA: Atom;
        atomB: Atom;
        distance: number;
    } | null = null;

    // 가장 가까운 결합 후보 검색
    for (const atomA of compoundAtoms) {
        const atomB = findBondableAtom(
            state,
            atomA,
            compoundId
        );

        if (!atomB) continue;

        const distance = vec2.distance(
            atomA.position,
            atomB.position
        );

        if (!bestPair || distance < bestPair.distance) {
            bestPair = { atomA, atomB, distance };
        }
    }

    if (!bestPair) return null;

    const bond: Bond = {
        id: getNextId(state.bonds),
        type: "covalent",
        atomA: bestPair.atomA.id,
        atomB: bestPair.atomB.id,
        order: 1,
    };

    state.bonds.push(bond);

    return bond;
}