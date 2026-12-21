import { ChemistryState, CovalentBond, Compound, ValenceElectronCount, ValenceElectronState, DirectionVectors, directions } from "./types.ts";
import { getAvailableDirections, getOccupiedDirections, getLoneElectronCount, getIonGroups, getCompoundAABB, formatIonCharge } from "./utils.ts";
import { vec2 } from 'linearly'

export class Renderer {
    private ctx: CanvasRenderingContext2D;

    constructor(canvas: HTMLCanvasElement) {
        const ctx = canvas.getContext("2d");

        if (!ctx) {
            throw new Error("Canvas 2D context unavailable");
        }

        this.ctx = ctx;
    }

    render(state: ChemistryState): void {
        this.clear();

        this.drawAtoms(state);
        this.drawBonds(state);
        this.drawLoneElectrons(state);
        this.drawIonGroups(state);
        this.drawCompoundBounds(state)
    }

    private clear(): void {
        const ctx = this.ctx;
        const canvas = ctx.canvas;

        if (ctx) {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
        }
    }

    // 원소 기호 렌더링
    private drawAtoms(state: ChemistryState): void {
        const ctx = this.ctx

        if (ctx) {
            ctx.font = "15pt '맑은 고딕'";
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = "black";

            for (const atom of state.atoms) {
                ctx.fillText(atom.symbol, atom.position[0], atom.position[1]);
            }
        }
    }

    // 결합 렌더링 (공유 결합만 함)
    private drawBonds(state: ChemistryState): void {
        for (const bond of state.bonds) {
            if (bond.type !== "covalent") continue;

            this.drawCovalentBond(state, bond);
        }
    }

    // 공유 결합 렌더링 (공유 전자쌍 표시)
    private drawCovalentBond(state: ChemistryState, bond: CovalentBond): void {
        const ctx = this.ctx;
        const atomMap = new Map(
            state.atoms.map(atom => [atom.id, atom])
        );
        const atomA = atomMap.get(bond.atomA);
        const atomB = atomMap.get(bond.atomB);

        if (!atomA || !atomB) return;

        const dx = atomB.position[0] - atomA.position[0];
        const dy = atomB.position[1] - atomA.position[1];

        const distance = Math.hypot(dx, dy);

        if (distance < 1) return;

        const ux = dx / distance;
        const uy = dy / distance;

        // 결합에 수직인 방향
        const px = -uy;
        const py = ux;

        const padding = 2;
        const radiusA = 10;
        const radiusB = 10;
        const spacing = 5;

        ctx.beginPath();
        ctx.strokeStyle = "black";
        ctx.lineWidth = 2;

        for (let i = 0; i < bond.order; i++) {
            const offset =
                (i - (bond.order - 1) / 2) * spacing;

            const startX =
                atomA.position[0] + ux * (radiusA + padding) + px * offset;
            const startY =
                atomA.position[1] + uy * (radiusA + padding) + py * offset;

            const endX =
                atomB.position[0] - ux * (radiusB + padding) + px * offset;
            const endY =
                atomB.position[1] - uy * (radiusB + padding) + py * offset;

            ctx.moveTo(startX, startY);
            ctx.lineTo(endX, endY);
        }

        ctx.stroke();
    }

    // 비공유 전자점 렌더링
    private drawLoneElectrons(state: ChemistryState): void {
        const ctx = this.ctx;

        for (const atom of state.atoms) {
            const availableDirections = getAvailableDirections(getOccupiedDirections(state, atom));
            const valenceElectronState: ValenceElectronState = {
                top: 0,
                right: 0,
                bottom: 0,
                left: 0
            };
            let remainingElectrons = getLoneElectronCount(state, atom);

            for (const direction of directions) {
                if (!availableDirections.includes(direction)) continue;
                if (remainingElectrons <= 0) break;

                const count = Math.min(remainingElectrons, 2);

                valenceElectronState[direction] =
                    count as ValenceElectronCount;

                remainingElectrons -= count;
            }

            for (let i = 0; i < 4; i++) {
                const direction = ["top", "right", "bottom", "left"][i] as keyof ValenceElectronState;
                const count = valenceElectronState[direction];
                const padding = 2;
                const radius = 10;

                const directionVector = DirectionVectors[direction];

                const perpendicular: vec2 = [
                    -directionVector[1],
                    directionVector[0],
                ];

                const centerX =
                    atom.position[0] + (radius + padding) * directionVector[0];

                const centerY =
                    atom.position[1] + (radius + padding) * directionVector[1];

                for (let j = 0; j < count; j++) {
                    const offset = count === 1
                        ? 0
                        : (j === 0 ? -4 : 4);

                    const dotX = centerX + perpendicular[0] * offset;
                    const dotY = centerY + perpendicular[1] * offset;

                    ctx.beginPath();
                    ctx.arc(dotX, dotY, 2, 0, 2 * Math.PI);
                    ctx.fillStyle = "black";
                    ctx.fill();
                }
            }
        }
    }

    // 이온 결합 렌더링 (대괄호 치고 전하 표시)
    private drawIonGroups(state: ChemistryState): void {
        const ctx = this.ctx;

        for (const compound of state.compounds) {
            const ionGroups = getIonGroups(state, compound.id);

            for (const atoms of ionGroups) {
                const charge = atoms.reduce(
                    (sum, atom) => sum + atom.charge,
                    0
                );

                const padding = 7.5;
                const atomRadius = 10;
                const bracketWidth = 7;

                const xs = atoms.map(atom => atom.position[0]);
                const ys = atoms.map(atom => atom.position[1]);

                const left = Math.min(...xs) - atomRadius - padding;
                const right = Math.max(...xs) + atomRadius + padding;

                const top = Math.min(...ys) - atomRadius - padding;
                const bottom = Math.max(...ys) + atomRadius + padding;

                ctx.strokeStyle = "black";
                ctx.lineWidth = 2;

                // 왼쪽 대괄호
                ctx.beginPath();
                ctx.moveTo(left + bracketWidth, top);
                ctx.lineTo(left, top);
                ctx.lineTo(left, bottom);
                ctx.lineTo(left + bracketWidth, bottom);
                ctx.stroke();

                // 오른쪽 대괄호
                ctx.beginPath();
                ctx.moveTo(right - bracketWidth, top);
                ctx.lineTo(right, top);
                ctx.lineTo(right, bottom);
                ctx.lineTo(right - bracketWidth, bottom);
                ctx.stroke();

                // 이온 전하
                ctx.fillStyle = "black";
                ctx.font = "14px sans-serif";
                ctx.textAlign = "left";
                ctx.textBaseline = "bottom";

                ctx.fillText(
                    formatIonCharge(charge),
                    right - 2.5,
                    top + 2.5
                );
            }
        }
    }

    private drawCompoundBounds(
        state: ChemistryState
    ): void {
        const ctx = this.ctx;

        for (const compound of state.compounds) {
            const bounds = getCompoundAABB(state, compound);
            if (!bounds) continue

            const width = bounds.max[0] - bounds.min[0];
            const height = bounds.max[1] - bounds.min[1];

            ctx.strokeStyle = "rgba(0, 0, 0, 1)";
            ctx.lineWidth = 1;
            ctx.strokeRect(
                bounds.min[0],
                bounds.min[1],
                width,
                height
            );
        }
    }
}