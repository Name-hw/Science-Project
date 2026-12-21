import { ElementTable } from "../ElementTable";

export type ElementSymbol = keyof typeof ElementTable;
export type ElementComposition = Map<ElementSymbol, number>;

export function parseChemicalFormula(
    formula: string
): ElementComposition {
    const input = formula.replace(/\s/g, "");

    // 원소 기호, 숫자, 괄호로 토큰 분리
    const tokens = input.match(/[A-Z][a-z]?|\d+|[()]/g) ?? [];

    if (!input || tokens.join("") !== input) {
        throw new Error("올바르지 않은 화학식입니다.");
    }

    let index = 0;

    function readCount(): number {
        const token = tokens[index];

        if (token && /^\d+$/.test(token)) {
            index++;

            const count = Number(token);

            if (count < 1) {
                throw new Error("원소 개수는 1 이상이어야 합니다.");
            }

            return count;
        }

        return 1;
    }

    function parseGroup(): ElementComposition {
        const result: ElementComposition = new Map();

        while (index < tokens.length && tokens[index] !== ")") {
            const token = tokens[index++];

            if (token === "(") {
                const nested = parseGroup();

                if (tokens[index] !== ")" || nested.size === 0) {
                    throw new Error("괄호의 짝이 맞지 않습니다.");
                }

                index++;

                const multiplier = readCount();

                for (const [symbol, count] of nested) {
                    result.set(
                        symbol,
                        (result.get(symbol) ?? 0) + count * multiplier
                    );
                }
            } else if (/^[A-Z][a-z]?$/.test(token)) {
                if (!(token in ElementTable)) {
                    throw new Error(`지원하지 않는 원소: ${token}`);
                }

                const symbol = token as ElementSymbol;
                const count = readCount();

                result.set(
                    symbol,
                    (result.get(symbol) ?? 0) + count
                );
            } else {
                throw new Error(`잘못된 화학식 토큰: ${token}`);
            }
        }

        return result;
    }

    const result = parseGroup();

    if (index !== tokens.length) {
        throw new Error("화학식의 괄호 또는 구문이 올바르지 않습니다.");
    }

    return result;
}

export function parseFormulaCoefficient(input: string): {
    coefficient: number;
    formula: string;
} {
    const match = input.trim().match(/^(\d+)\s*(.+)$/);

    if (!match) {
        return {
            coefficient: 1,
            formula: input.trim()
        };
    }

    const coefficient = Number(match[1]);
    const formula = match[2].trim();

    if (
        !Number.isSafeInteger(coefficient) ||
        coefficient < 1 ||
        !formula
    ) {
        throw new Error("잘못된 화학식입니다.");
    }

    return { coefficient, formula };
}

export function hasSameComposition(
    formulaA: string,
    formulaB: string
): boolean {
    const compositionA = parseChemicalFormula(formulaA);
    const compositionB = parseChemicalFormula(formulaB);

    if (compositionA.size !== compositionB.size) {
        return false;
    }

    for (const [symbol, count] of compositionA) {
        if (compositionB.get(symbol) !== count) {
            return false;
        }
    }

    return true;
}

export function normalizeChemicalFormula(formula: string): string {
    const composition = parseChemicalFormula(formula);
    const hasCarbon = composition.has("C");

    const symbols = [...composition.keys()].sort((a, b) => {
        if (hasCarbon) {
            const priority = (symbol: ElementSymbol) => {
                if (symbol === "C") return 0;
                if (symbol === "H") return 1;
                return 2;
            };

            const difference = priority(a) - priority(b);

            if (difference !== 0) return difference;
        }

        return a < b ? -1 : a > b ? 1 : 0;
    });

    return symbols.map(symbol => {
        const count = composition.get(symbol)!;

        return symbol + (count === 1 ? "" : count);
    }).join("");
}