import { CARD_TYPES, RANK_VALUES } from './config.js';

/**
 * 牌型验证器 - 用于识别各种牌型并比较大小
 * 支持的牌型：单张、对子、三张、炸弹、王炸、三带一、三带二、顺子、连对
 */
export class CardValidator {
    /**
     * 识别牌型
     * 返回牌型类型和关键值，无法识别返回null
     */
    static getType(cards) {
        if (!cards || cards.length === 0) return null;

        const values = cards.map(c => c.value).sort((a, b) => a - b);
        const counts = {};
        for (const v of values) {
            counts[v] = (counts[v] || 0) + 1;
        }

        const countValues = Object.values(counts).sort((a, b) => b - a);
        const uniqueValues = Object.keys(counts).map(Number).sort((a, b) => a - b);

        if (cards.length === 1) {
            return { type: CARD_TYPES.SINGLE, value: values[0] };
        }

        if (cards.length === 2) {
            if (values[0] === values[1]) {
                return { type: CARD_TYPES.PAIR, value: values[0] };
            }
            if (values[0] === 16 && values[1] === 17) {
                return { type: CARD_TYPES.ROCKET, value: 17 };
            }
        }

        if (cards.length === 3 && countValues[0] === 3) {
            return { type: CARD_TYPES.TRIPLE, value: uniqueValues[0] };
        }

        if (cards.length === 4) {
            if (countValues[0] === 4) {
                return { type: CARD_TYPES.BOMB, value: uniqueValues[0] };
            }
            if (countValues[0] === 3) {
                return { type: CARD_TYPES.TRIPLE_ONE, value: uniqueValues.find(v => counts[v] === 3) };
            }
        }

        if (cards.length === 5 && countValues[0] === 3 && countValues[1] === 2) {
            return { type: CARD_TYPES.TRIPLE_TWO, value: uniqueValues.find(v => counts[v] === 3) };
        }

        if (cards.length >= 5 && countValues.every(c => c === 1)) {
            if (this._isConsecutive(uniqueValues) && uniqueValues[uniqueValues.length - 1] <= 14) {
                return { type: CARD_TYPES.STRAIGHT, value: uniqueValues[uniqueValues.length - 1], length: cards.length };
            }
        }

        if (cards.length >= 6 && cards.length % 2 === 0 && countValues.every(c => c === 2)) {
            if (this._isConsecutive(uniqueValues) && uniqueValues[uniqueValues.length - 1] <= 14) {
                return { type: CARD_TYPES.STRAIGHT_PAIR, value: uniqueValues[uniqueValues.length - 1], length: cards.length / 2 };
            }
        }

        return null;
    }

    /**
     * 检查数值是否连续
     * 【重要Bug修复】差值应该是1，不是2！
     */
    static _isConsecutive(values) {
        for (let i = 1; i < values.length; i++) {
            if (values[i] - values[i - 1] !== 1) {
                return false;
            }
        }
        return true;
    }

    /**
     * 判断当前牌是否能压过上一手牌
     * 规则：王炸最大 > 炸弹 > 同类型牌比大小
     */
    static canBeat(cards, type, lastCards, lastType) {
        if (!lastType) return true;

        if (type.type === CARD_TYPES.ROCKET) return true;
        if (type.type === CARD_TYPES.BOMB && lastType.type !== CARD_TYPES.BOMB && lastType.type !== CARD_TYPES.ROCKET) {
            return true;
        }

        if (type.type !== lastType.type) return false;

        if (type.type === CARD_TYPES.STRAIGHT || type.type === CARD_TYPES.STRAIGHT_PAIR) {
            return type.length === lastType.length && type.value > lastType.value;
        }

        return type.value > lastType.value;
    }
}
