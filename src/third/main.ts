import { Atom, ChemistryState } from "./types";
import { getCompoundAtoms, appendCompound, combineCompound } from "./utils";
import { Renderer } from "./Renderer";
import { vec2 } from 'linearly'
import { fetchCompoundMolBlock, searchCompounds } from "./Chemistry/PubChem/PubChemClient";
import { molBlockToChemistryState } from "./Chemistry/MoleculeConverter";

const molecule_input = document.getElementById('moleculeInput') as HTMLInputElement;
const create_button = document.getElementById('createButton') as HTMLButtonElement;

const canvas = document.getElementById('canvas') as HTMLCanvasElement;
const renderer = new Renderer(canvas);
let chemistryState: ChemistryState = {
    compounds: [],
    atoms: [],
    bonds: [],
};

const ATOM_RADIUS = 20;

let lastTime: number | null = null; // 초 단위임

let selectedCompoundId: number | null = null;
let selectedCompoundAtoms: Atom[] = [];
let draggedAtoms: {
    atom: ChemistryState["atoms"][number];
    startPosition: vec2;
}[] = [];
let dragStartAtomPosition: vec2 = [0, 0];
let dragOffset: vec2 = [0, 0];
let isDragging = false;

function getCanvasPosition(event: PointerEvent): vec2 {
    const rect = canvas.getBoundingClientRect();

    return [
        (event.clientX - rect.left) * (canvas.width / rect.width),
        (event.clientY - rect.top) * (canvas.height / rect.height),
    ];
}

async function buildChemistryState(
    input: string
): Promise<ChemistryState> {
    const result = await searchCompounds(input);

    const cid = result.recommendedCid;

    if (cid === null) {
        throw new Error("화합물을 자동으로 선택할 수 없습니다.");
    }

    const molBlock = await fetchCompoundMolBlock(cid);

    return molBlockToChemistryState(
        molBlock,
        canvas.width,
        canvas.height,
        input
    );
}

//
// 코드 구조
// 1. 초기화
// 2. 메인루프(계산, 애니메이션)
// 3. 이벤트 처리

// 1. 초기화
async function init() {
    canvas.width = window.innerWidth - 75;
    canvas.height = window.innerHeight * (3 / 4);

    chemistryState = await buildChemistryState("H2O");
}

// 2. 메인루프
function mainLoop() {
    //calculate();
    animate(performance.now());

    requestAnimationFrame(mainLoop);
}

// 2-1. 분자 렌더링
function animate(timestamp: number): void {
    if (lastTime !== null) {
        renderer.render(chemistryState);
    }

    lastTime = timestamp;
}

// 3. 이벤트 처리
function canvasDragStart(event: PointerEvent) {
    const pointerPosition = getCanvasPosition(event);

    // 가장 위에 그려진 원자부터 검사
    const atom = [...chemistryState.atoms].reverse().find(atom => {
        return vec2.distance(pointerPosition, atom.position) <= ATOM_RADIUS;
    });
    if (!atom) return;

    const compound = chemistryState.compounds.find(
        compound => compound.atomIds.includes(atom.id)
    );
    if (!compound) return;

    const compoundAtoms = getCompoundAtoms(
        chemistryState,
        compound.id
    );

    canvas.setPointerCapture(event.pointerId);

    selectedCompoundId = compound.id
    selectedCompoundAtoms = compoundAtoms
    draggedAtoms = compoundAtoms.map(atom => ({
        atom,
        startPosition: [...atom.position],
    }));
    dragStartAtomPosition = [...atom.position];
    dragOffset = [
        atom.position[0] - pointerPosition[0],
        atom.position[1] - pointerPosition[1],
    ];
    isDragging = true;
}

function canvasDragMove(event: PointerEvent) {
    if (!isDragging || selectedCompoundId === null) return;

    const pointerPosition = getCanvasPosition(event);

    const targetPosition: vec2 = [
        pointerPosition[0] + dragOffset[0],
        pointerPosition[1] + dragOffset[1],
    ];

    // 선택한 원자의 이동량
    const delta: vec2 = [
        targetPosition[0] - dragStartAtomPosition[0],
        targetPosition[1] - dragStartAtomPosition[1],
    ];

    // 연결된 모든 원자에 동일한 이동량 적용
    for (const { atom, startPosition } of draggedAtoms) {
        atom.position = [
            startPosition[0] + delta[0],
            startPosition[1] + delta[1],
        ];
    }
}

function canvasDragEnd() {
    if (selectedCompoundId) {
        combineCompound(chemistryState, selectedCompoundId, selectedCompoundAtoms);
    }

    selectedCompoundId = null;
    draggedAtoms = [];
    isDragging = false;
}

async function createMolecule() {
    try {
        const nextState = await buildChemistryState(
            molecule_input.value
        );

        appendCompound(chemistryState, nextState);

        renderer.render(chemistryState);

    } catch (error) {
        console.error("분자 생성 실패:", error);
    }
}

////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////

init().catch(error => {
    console.error("초기화 실패:", error);
});
mainLoop();
canvas.addEventListener('pointerdown', canvasDragStart);
canvas.addEventListener('pointermove', canvasDragMove);
canvas.addEventListener('pointerup', canvasDragEnd);
canvas.addEventListener('pointercancel', canvasDragEnd);
canvas.addEventListener('lostpointercapture', canvasDragEnd);
molecule_input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
        createMolecule();
    }
});
create_button.addEventListener('click', createMolecule);

////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////

// PubChem 테스트
//async function testConverter() {
//    const result = await searchCompounds("adenine");

//    const cid = result.recommendedCid;

//    if (cid === null) {
//        throw new Error("화합물을 자동으로 선택할 수 없습니다.");
//    }

//    const molBlock = await fetchCompoundMolBlock(cid);

//    const state = molBlockToChemistryState(
//        molBlock,
//        canvas.width,
//        canvas.height
//    );

//    console.log("Atoms:", state.atoms);
//    console.log("Bonds:", state.bonds);

//    renderer.render(state);
//}

//testConverter().catch(console.error);