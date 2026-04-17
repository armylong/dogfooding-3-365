/**
 * 玩家类
 * 表示游戏中的一个玩家
 */
export class Player {
    /**
     * 构造函数
     * @param {number} id - 玩家ID
     * @param {string} name - 玩家名称
     * @param {boolean} isAI - 是否为AI玩家
     */
    constructor(id, name, isAI) {
        this.id = id;
        this.name = name;
        this.isAI = isAI;
        this.cards = [];
        this.isLandlord = false;
    }

    /**
     * 添加一张牌到手牌
     * @param {Card} card - 要添加的牌
     */
    addCard(card) {
        this.cards.push(card);
    }

    /**
     * 对手牌进行排序（从大到小）
     */
    sortCards() {
        this.cards.sort((a, b) => b.value - a.value);
    }
}
