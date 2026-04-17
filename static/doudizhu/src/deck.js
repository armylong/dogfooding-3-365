/**
 * 扑克牌和牌组相关类
 */
import { SUITS, RANKS, RANK_VALUES } from './config.js';

/**
 * 扑克牌类
 * 表示一张扑克牌
 */
export class Card {
    /**
     * 构造函数
     * @param {string} suit - 花色（♠♥♣♦）
     * @param {string} rank - 点数（3-10, J, Q, K, A, 2, 小王, 大王）
     * @param {number} value - 牌值（用于比较大小）
     */
    constructor(suit, rank, value) {
        this.suit = suit;
        this.rank = rank;
        this.value = value;
    }
}

/**
 * 牌组类
 * 表示一副扑克牌，包含洗牌和发牌功能
 */
export class Deck {
    /**
     * 构造函数 - 初始化一副完整的扑克牌
     */
    constructor() {
        this.cards = [];
        this.reset();
    }

    /**
     * 重置牌组为初始状态（54张牌）
     */
    reset() {
        this.cards = [];

        for (const suit of SUITS) {
            for (const rank of RANKS) {
                this.cards.push(new Card(suit, rank, RANK_VALUES[rank]));
            }
        }

        this.cards.push(new Card('', '小王', 16));
        this.cards.push(new Card('', '大王', 17));
    }

    /**
     * 洗牌（随机打乱牌组顺序）
     */
    shuffle() {
        for (let i = this.cards.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [this.cards[i], this.cards[j]] = [this.cards[j], this.cards[i]];
        }
    }

    /**
     * 发牌（从牌组顶部取一张牌）
     * @returns {Card} 发出的牌
     */
    deal() {
        return this.cards.pop();
    }
}
