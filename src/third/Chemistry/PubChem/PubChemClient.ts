import {
    hasSameComposition,
    normalizeChemicalFormula,
    parseChemicalFormula
} from "../FormulaParser";

export interface CompoundCandidate {
    cid: number;
    formula: string;
    name: string;
    iupacName: string;
}

export interface CompoundSearchResult {
    candidates: CompoundCandidate[];
    recommendedCid: number | null;
}

const PUBCHEM_API =
    "https://pubchem.ncbi.nlm.nih.gov/rest/pug";

const KOREAN_ALIASES: Record<string, string> = {
    "물": "water",
    "에탄올": "ethanol",
    "에틸알코올": "ethanol",
    "메테인": "methane",
    "메탄": "methane",
    "이산화탄소": "carbon dioxide",
    "암모니아": "ammonia",
    "벤젠": "benzene",
};

interface PropertyResponse {
    PropertyTable?: {
        Properties?: {
            CID: number;
            MolecularFormulaNoCharge: string;
            IUPACName?: string;
        }[];
    };
}

function isChemicalFormula(input: string): boolean {
    try {
        parseChemicalFormula(input.replace(/\s/g, ""));
        return true;
    } catch {
        return false;
    }
}

async function searchByFormula(
    formula: string
): Promise<CompoundSearchResult> {
    const inputFormula = formula.replace(/\s/g, "");

    // 괄호를 풀고 PubChem에서 사용할 표준 화학식 생성
    const canonicalFormula =
        normalizeChemicalFormula(inputFormula);

    const url =
        `${PUBCHEM_API}/compound/fastformula/` +
        `${encodeURIComponent(canonicalFormula)}/property/` +
        `MolecularFormulaNoCharge,IUPACName/JSON?MaxRecords=20`;

    const candidates = await fetchCompoundProperties(url);

    // 실제 화학 조성 비교
    const exactCandidates = candidates.filter(candidate =>
        hasSameComposition(inputFormula, candidate.formula)
    );

    return {
        candidates: exactCandidates,
        recommendedCid: exactCandidates[0]?.cid ?? null,
    };
}

async function searchByName(
    input: string
): Promise<CompoundSearchResult> {
    const normalizedName = KOREAN_ALIASES[input] ?? input;

    const url =
        `${PUBCHEM_API}/compound/name/` +
        `${encodeURIComponent(normalizedName)}/property/` +
        `MolecularFormulaNoCharge,IUPACName/JSON`;

    const candidates = await fetchCompoundProperties(url);

    if (candidates.length > 0 && KOREAN_ALIASES[input]) {
        candidates[0].name = input;
    }

    return {
        candidates,
        recommendedCid:
            candidates.length === 1
                ? candidates[0].cid
                : null,
    };
}

const searchCache = new Map<string, CompoundSearchResult>();

export async function searchCompounds(
    input: string
): Promise<CompoundSearchResult> {
    const normalizedInput = input.trim();

    if (!normalizedInput) {
        throw new Error("화학식 또는 화합물 이름을 입력하세요.");
    }

    const cacheKey = normalizedInput.toLowerCase();

    const cached = searchCache.get(cacheKey);

    if (cached) {
        return cached;
    }

    const result = isChemicalFormula(normalizedInput)
        ? await searchByFormula(normalizedInput)
        : await searchByName(normalizedInput);

    searchCache.set(cacheKey, result);

    return result;
}

export async function fetchCompoundMolBlock(
    cid: number
): Promise<string> {
    const url =
        `${PUBCHEM_API}/compound/cid/${cid}/SDF?record_type=2d`;

    const response = await fetch(url);

    if (!response.ok) {
        throw new Error(
            `분자 구조 다운로드 실패: HTTP ${response.status}`
        );
    }

    const sdf = await response.text();

    const lines = sdf.replace(/\r/g, "").split("\n");
    const endIndex = lines.findIndex(
        line => line.trim() === "M  END"
    );

    if (endIndex === -1) {
        throw new Error("올바른 SDF 구조 데이터가 아닙니다.");
    }

    // MolBlock 부분만 추출
    return lines.slice(0, endIndex + 1).join("\n");
}

async function fetchCompoundProperties(
    url: string
): Promise<CompoundCandidate[]> {
    const response = await fetch(url);

    if (response.status === 404) {
        return [];
    }

    if (!response.ok) {
        throw new Error(
            `PubChem 요청 실패: HTTP ${response.status}`
        );
    }

    const data = await response.json() as PropertyResponse;

    return (data.PropertyTable?.Properties ?? []).map(item => ({
        cid: item.CID,
        formula: item.MolecularFormulaNoCharge,
        name: item.IUPACName ?? `CID ${item.CID}`,
        iupacName: item.IUPACName ?? "",
    }));
}

const molBlockCache = new Map<number, string>();
const molBlockRequests = new Map<number, Promise<string>>();

export async function fetchCompoundMolBlockCached(
    cid: number
): Promise<string> {
    const cached = molBlockCache.get(cid);
    if (cached !== undefined) return cached;

    const pending = molBlockRequests.get(cid);
    if (pending) return pending;

    const request = fetchCompoundMolBlock(cid)
        .then(molBlock => {
            molBlockCache.set(cid, molBlock);
            return molBlock;
        })
        .finally(() => {
            molBlockRequests.delete(cid);
        });

    molBlockRequests.set(cid, request);

    return request;
}