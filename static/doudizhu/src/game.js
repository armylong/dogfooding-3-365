/**
 * 斗地主游戏主类
 * 负责游戏流程控制、玩家交互、AI逻辑等
 */
import { Deck } from './deck.js';
import { Player } from './player.js';
import { Renderer } from './renderer.js';
import { CardValidator } from './validator.js';
import { COLORS, GAME_STATES, CARD_WIDTH, CARD_HEIGHT, CARD_OVERLAP, CARD_TYPES } from './config.js';

export class Game {
    /**
     * 构造函数 - 初始化游戏
     * @param {HTMLCanvasElement} canvas - 画布元素
     */
    constructor(canvas) {
        this.canvas = canvas;
        this.renderer = new Renderer(canvas);
        this.deck = new Deck();
        this.players = [];
        this.landlordIndex = -1;
        this.currentIndex = 0;
        this.state = GAME_STATES.WAITING;
        this.lastPlay = null;
        this.lastPlayPlayer = -1;
        this.passCount = 0;
        this.bottomCards = [];
        this.selectedCards = [];
        this.bidRound = 0;
        this.firstBidder = -1;
        this.hasBid = false;

        this._init();
    }

    /**
     * 初始化画布尺寸
     */
    _init() {
        this.canvas.width = 1000;
        this.canvas.height = 700;
        this._render();
    }

    /**
     * 开始新游戏
     * 洗牌、发牌、初始化抢地主阶段
     */
    start() {
        this.deck.shuffle();
        
        this.players = [
            new Player(0, '你', false),
            new Player(1, '电脑1', true),
            new Player(2, '电脑2', true)
        ];

        for (let i = 0; i < 51; i++) {
            this.players[i % 3].addCard(this.deck.deal());
        }

        this.bottomCards = [this.deck.deal(), this.deck.deal(), this.deck.deal()];

        for (const player of this.players) {
            player.sortCards();
        }

        this.state = GAME_STATES.BIDDING;
        this.currentIndex = Math.floor(Math.random() * 3);
        this.firstBidder = this.currentIndex;
        this.landlordIndex = -1;
        this.lastPlay = null;
        this.lastPlayPlayer = -1;
        this.passCount = 0;
        this.selectedCards = [];
        this.bidRound = 0;
        this.hasBid = false;

        this._render();

        if (this.players[this.currentIndex].isAI) {
            setTimeout(() => this._aiBid(), 500);
        }
    }

    /**
     * 评估手牌强度
     * 用于AI决定是否抢地主
     * @param {Array} cards - 手牌数组
     * @returns {number} 手牌评分
     */
    _evaluateHand(cards) {
        let score = 0;
        const counts = {};
        
        for (const card of cards) {
            counts[card.value] = (counts[card.value] || 0) + 1;
            if (card.value >= 15) {
                score += 3;
            } else if (card.value >= 13) {
                score += 1;
            }
        }
        
        for (const value in counts) {
            if (counts[value] === 4) {
                score += 8;
            } else if (counts[value] === 3) {
                score += 3;
            }
        }
        
        const hasSmallJoker = cards.some(c => c.value === 16);
        const hasBigJoker = cards.some(c => c.value === 17);
        if (hasSmallJoker && hasBigJoker) {
            score += 10;
        } else if (hasSmallJoker || hasBigJoker) {
            score += 4;
        }
        
        return score;
    }

    /**
     * AI抢地主决策
     * 根据手牌强度决定是否抢地主
     */
    _aiBid() {
        if (this.state !== GAME_STATES.BIDDING) return;

        const player = this.players[this.currentIndex];
        const handScore = this._evaluateHand(player.cards);
        
        const shouldBid = handScore >= 8;

        if (shouldBid) {
            this._becomeLandlord(this.currentIndex);
        } else {
            this._passBid(this.currentIndex);
        }
    }

    /**
     * 玩家抢地主
     * @param {number} playerIndex - 玩家索引
     */
    _bidLandlord(playerIndex) {
        this.hasBid = true;
        this._becomeLandlord(playerIndex);
    }

    /**
     * 玩家不抢
     * @param {number} playerIndex - 玩家索引
     */
    _passBid(playerIndex) {
        this.bidRound++;
        
        if (this.bidRound >= 3) {
            if (this.hasBid) {
                this._becomeLandlord(this.firstBidder);
            } else {
                this.restart();
                setTimeout(() => this.start(), 500);
            }
            return;
        }
        
        this._nextBidder();
    }

    /**
     * 切换到下一个抢地主的玩家
     */
    _nextBidder() {
        this.currentIndex = (this.currentIndex + 1) % 3;
        this._render();

        if (this.players[this.currentIndex].isAI) {
            setTimeout(() => this._aiBid(), 500);
        }
    }

    /**
     * 成为地主
     * @param {number} index - 玩家索引
     */
    _becomeLandlord(index) {
        this.landlordIndex = index;
        this.players[index].isLandlord = true;

        for (const card of this.bottomCards) {
            this.players[index].addCard(card);
        }
        this.players[index].sortCards();

        this.state = GAME_STATES.PLAYING;
        this.currentIndex = index;
        this._render();

        if (this.players[this.currentIndex].isAI) {
            setTimeout(() => this._aiPlay(), 1000);
        }
    }

    /**
     * 处理鼠标点击事件
     * @param {number} x - 点击X坐标
     * @param {number} y - 点击Y坐标
     */
    handleClick(x, y) {
        if (this.state === GAME_STATES.WAITING) {
            if (this._isButtonClicked(x, y, this.canvas.width / 2 - 60, this.canvas.height / 2 - 20, 120, 40)) {
                this.start();
            }
            return;
        }

        if (this.state === GAME_STATES.BIDDING && !this.players[this.currentIndex].isAI) {
            if (this._isButtonClicked(x, y, this.canvas.width / 2 - 130, this.canvas.height / 2 - 20, 120, 40)) {
                this._bidLandlord(this.currentIndex);
            } else if (this._isButtonClicked(x, y, this.canvas.width / 2 + 10, this.canvas.height / 2 - 20, 120, 40)) {
                this._passBid(this.currentIndex);
            }
            return;
        }

        if (this.state === GAME_STATES.PLAYING && !this.players[this.currentIndex].isAI) {
            const player = this.players[0];
            const startX = this.canvas.width / 2 - (player.cards.length * CARD_OVERLAP) / 2;

            for (let i = player.cards.length - 1; i >= 0; i--) {
                const cardX = startX + i * CARD_OVERLAP;
                const cardY = this.canvas.height - CARD_HEIGHT - 80;
                const isSelected = this.selectedCards.includes(i);

                if (x >= cardX && x <= cardX + CARD_WIDTH && y >= cardY - (isSelected ? 20 : 0) && y <= cardY + CARD_HEIGHT) {
                    if (this.selectedCards.includes(i)) {
                        this.selectedCards = this.selectedCards.filter(idx => idx !== i);
                    } else {
                        this.selectedCards.push(i);
                    }
                    this._render();
                    return;
                }
            }

            if (this._isButtonClicked(x, y, this.canvas.width / 2 - 130, this.canvas.height - 50, 120, 40)) {
                this.playSelected();
            } else if (this._isButtonClicked(x, y, this.canvas.width / 2 + 10, this.canvas.height - 50, 120, 40)) {
                this.pass();
            }
        }

        if (this.state === GAME_STATES.GAME_OVER) {
            if (this._isButtonClicked(x, y, this.canvas.width / 2 - 60, this.canvas.height / 2 + 30, 120, 40)) {
                this.restart();
            }
        }
    }

    /**
     * 检测按钮是否被点击
     * @param {number} x - 点击X坐标
     * @param {number} y - 点击Y坐标
     * @param {number} bx - 按钮X坐标
     * @param {number} by - 按钮Y坐标
     * @param {number} bw - 按钮宽度
     * @param {number} bh - 按钮高度
     * @returns {boolean} 是否点击了按钮
     */
    _isButtonClicked(x, y, bx, by, bw, bh) {
        return x >= bx && x <= bx + bw && y >= by && y <= by + bh;
    }

    /**
     * 玩家出牌
     */
    playSelected() {
        if (this.state !== GAME_STATES.PLAYING || this.players[this.currentIndex].isAI) return;
        if (this.selectedCards.length === 0) return;

        const player = this.players[0];
        const cards = this.selectedCards.map(i => player.cards[i]).sort((a, b) => a.value - b.value);
        
        const type = CardValidator.getType(cards);
        if (!type) {
            return;
        }

        if (this.lastPlay && this.lastPlayPlayer !== this.currentIndex) {
            if (!CardValidator.canBeat(cards, type, this.lastPlay, this.lastPlayType)) {
                return;
            }
        }

        this._playCards(this.currentIndex, cards, type);
    }

    /**
     * 执行出牌操作
     * @param {number} playerIndex - 玩家索引
     * @param {Array} cards - 出的牌
     * @param {Object} type - 牌型
     */
    _playCards(playerIndex, cards, type) {
        const player = this.players[playerIndex];
        
        player.cards = player.cards.filter((_, i) => !this.selectedCards.includes(i) || playerIndex !== 0);
        if (playerIndex === 0) {
            this.selectedCards = [];
        } else {
            player.cards = player.cards.filter(c => !cards.includes(c));
        }

        this.lastPlay = cards;
        this.lastPlayType = type;
        this.lastPlayPlayer = playerIndex;
        this.passCount = 0;

        if (player.cards.length === 0) {
            this._gameOver(playerIndex);
            return;
        }

        this._nextPlayer();
    }

    /**
     * 玩家不出
     */
    pass() {
        if (this.state !== GAME_STATES.PLAYING || this.players[this.currentIndex].isAI) return;
        if (!this.lastPlay || this.lastPlayPlayer === this.currentIndex) return;

        this.passCount++;
        if (this.passCount >= 2) {
            this.lastPlay = null;
            this.lastPlayType = null;
            this.passCount = 0;
        }

        this._nextPlayer();
    }

    /**
     * 切换到下一个玩家
     */
    _nextPlayer() {
        this.currentIndex = (this.currentIndex + 1) % 3;
        this._render();

        if (this.players[this.currentIndex].isAI) {
            setTimeout(() => this._aiPlay(), 800);
        }
    }

    /**
     * AI出牌逻辑
     */
    _aiPlay() {
        if (this.state !== GAME_STATES.PLAYING) return;

        const player = this.players[this.currentIndex];
        const cards = this._findPlayableCards(player);

        if (cards && cards.length > 0) {
            const type = CardValidator.getType(cards);
            this._playCards(this.currentIndex, cards, type);
        } else {
            this.passCount++;
            if (this.passCount >= 2) {
                this.lastPlay = null;
                this.lastPlayType = null;
                this.passCount = 0;
            }
            this._nextPlayer();
        }
    }

    /**
     * 查找AI可以出的牌
     * @param {Player} player - AI玩家
     * @returns {Array|null} 可出的牌，无则返回null
     */
    _findPlayableCards(player) {
        const cards = player.cards.slice().sort((a, b) => a.value - b.value);
        
        if (!this.lastPlay || this.lastPlayPlayer === this.currentIndex) {
            return this._findSmallestPlay(cards);
        }

        return this._findBeatingPlay(cards, this.lastPlay, this.lastPlayType);
    }

    /**
     * 查找最小的可出牌型（主动出牌时使用）
     * 优先出单张，其次对子，再次三张
     * @param {Array} cards - 排序后的手牌
     * @returns {Array} 要出的牌
     */
    _findSmallestPlay(cards) {
        const counts = this._getCardCounts(cards);
        
        const singles = cards.filter(c => counts[c.value] === 1);
        if (singles.length > 0) {
            return [singles[0]];
        }
        
        for (const card of cards) {
            if (counts[card.value] >= 2) {
                const pair = cards.filter(c => c.value === card.value).slice(0, 2);
                return pair;
            }
        }
        
        for (const card of cards) {
            if (counts[card.value] >= 3) {
                const triple = cards.filter(c => c.value === card.value).slice(0, 3);
                return triple;
            }
        }
        
        return [cards[0]];
    }

    /**
     * 查找能压过上家的牌
     * @param {Array} cards - 排序后的手牌
     * @param {Array} lastPlay - 上家出的牌
     * @param {Object} lastType - 上家牌型
     * @returns {Array|null} 能压过的牌，无则返回null
     */
    _findBeatingPlay(cards, lastPlay, lastType) {
        const counts = this._getCardCounts(cards);
        const lastValue = lastType.value;
        
        if (lastType.type === CARD_TYPES.SINGLE) {
            for (const card of cards) {
                if (card.value > lastValue) {
                    return [card];
                }
            }
        }
        
        if (lastType.type === CARD_TYPES.PAIR) {
            for (const card of cards) {
                if (card.value > lastValue && counts[card.value] >= 2) {
                    return cards.filter(c => c.value === card.value).slice(0, 2);
                }
            }
        }
        
        if (lastType.type === CARD_TYPES.TRIPLE) {
            for (const card of cards) {
                if (card.value > lastValue && counts[card.value] >= 3) {
                    return cards.filter(c => c.value === card.value).slice(0, 3);
                }
            }
        }
        
        if (lastType.type === CARD_TYPES.TRIPLE_ONE) {
            for (const card of cards) {
                if (card.value > lastValue && counts[card.value] >= 3) {
                    const triple = cards.filter(c => c.value === card.value).slice(0, 3);
                    const kicker = cards.find(c => c.value !== card.value);
                    if (kicker) {
                        return [...triple, kicker];
                    }
                }
            }
        }
        
        if (lastType.type === CARD_TYPES.TRIPLE_TWO) {
            for (const card of cards) {
                if (card.value > lastValue && counts[card.value] >= 3) {
                    const triple = cards.filter(c => c.value === card.value).slice(0, 3);
                    for (const pairCard of cards) {
                        if (pairCard.value !== card.value && counts[pairCard.value] >= 2) {
                            const pair = cards.filter(c => c.value === pairCard.value).slice(0, 2);
                            return [...triple, ...pair];
                        }
                    }
                }
            }
        }
        
        if (lastType.type === CARD_TYPES.STRAIGHT) {
            const straight = this._findStraight(cards, lastType.length, lastValue);
            if (straight) return straight;
        }
        
        if (lastType.type === CARD_TYPES.STRAIGHT_PAIR) {
            const straightPair = this._findStraightPair(cards, lastType.length, lastValue);
            if (straightPair) return straightPair;
        }
        
        for (const card of cards) {
            if (counts[card.value] === 4) {
                return cards.filter(c => c.value === card.value);
            }
        }
        
        const hasSmallJoker = cards.some(c => c.value === 16);
        const hasBigJoker = cards.some(c => c.value === 17);
        if (hasSmallJoker && hasBigJoker) {
            return cards.filter(c => c.value === 16 || c.value === 17);
        }
        
        return null;
    }

    /**
     * 统计每种牌值的数量
     * @param {Array} cards - 手牌数组
     * @returns {Object} 牌值到数量的映射
     */
    _getCardCounts(cards) {
        const counts = {};
        for (const card of cards) {
            counts[card.value] = (counts[card.value] || 0) + 1;
        }
        return counts;
    }

    /**
     * 查找顺子
     * @param {Array} cards - 手牌数组
     * @param {number} length - 顺子长度
     * @param {number} minValue - 最小牌值（需要大于此值）
     * @returns {Array|null} 顺子牌组，无则返回null
     */
    _findStraight(cards, length, minValue) {
        const uniqueValues = [...new Set(cards.map(c => c.value))].filter(v => v <= 14).sort((a, b) => a - b);
        
        for (let start = 0; start <= uniqueValues.length - length; start++) {
            const straightValues = uniqueValues.slice(start, start + length);
            if (straightValues[straightValues.length - 1] > minValue && 
                this._isConsecutive(straightValues)) {
                const result = [];
                for (const v of straightValues) {
                    result.push(cards.find(c => c.value === v));
                }
                return result;
            }
        }
        return null;
    }

    /**
     * 查找连对
     * @param {Array} cards - 手牌数组
     * @param {number} pairCount - 对子数量
     * @param {number} minValue - 最小牌值（需要大于此值）
     * @returns {Array|null} 连对牌组，无则返回null
     */
    _findStraightPair(cards, pairCount, minValue) {
        const counts = this._getCardCounts(cards);
        const pairValues = Object.keys(counts)
            .map(Number)
            .filter(v => v <= 14 && counts[v] >= 2)
            .sort((a, b) => a - b);
        
        for (let start = 0; start <= pairValues.length - pairCount; start++) {
            const straightValues = pairValues.slice(start, start + pairCount);
            if (straightValues[straightValues.length - 1] > minValue && 
                this._isConsecutive(straightValues)) {
                const result = [];
                for (const v of straightValues) {
                    const pair = cards.filter(c => c.value === v).slice(0, 2);
                    result.push(...pair);
                }
                return result;
            }
        }
        return null;
    }

    /**
     * 检查数组是否连续
     * @param {Array} values - 排序后的数值数组
     * @returns {boolean} 是否连续
     */
    _isConsecutive(values) {
        for (let i = 1; i < values.length; i++) {
            if (values[i] - values[i - 1] !== 1) {
                return false;
            }
        }
        return true;
    }

    /**
     * 游戏结束处理
     * @param {number} winnerIndex - 获胜玩家索引
     */
    _gameOver(winnerIndex) {
        this.state = GAME_STATES.GAME_OVER;
        this.winner = this.players[winnerIndex];
        this._render();
    }

    /**
     * 重新开始游戏
     */
    restart() {
        this.state = GAME_STATES.WAITING;
        this.deck = new Deck();
        this.players = [];
        this.landlordIndex = -1;
        this.currentIndex = 0;
        this.lastPlay = null;
        this.lastPlayPlayer = -1;
        this.passCount = 0;
        this.bottomCards = [];
        this.selectedCards = [];
        this.bidRound = 0;
        this.firstBidder = -1;
        this.hasBid = false;
        this._render();
    }

    /**
     * 渲染游戏画面
     */
    _render() {
        this.renderer.clear();
        this.renderer.drawBackground();

        if (this.state === GAME_STATES.WAITING) {
            this.renderer.drawButton(this.canvas.width / 2 - 60, this.canvas.height / 2 - 20, 120, 40, '开始游戏');
            return;
        }

        this.renderer.drawPlayers(this.players, this.currentIndex, this.landlordIndex);

        if (this.bottomCards.length > 0) {
            this.renderer.drawBottomCards(this.bottomCards, this.state === GAME_STATES.PLAYING);
        }

        if (this.lastPlay) {
            this.renderer.drawLastPlay(this.lastPlay, this.lastPlayPlayer);
        }

        if (this.state === GAME_STATES.BIDDING) {
            if (!this.players[this.currentIndex].isAI) {
                this.renderer.drawButton(this.canvas.width / 2 - 130, this.canvas.height / 2 - 20, 120, 40, '抢地主');
                this.renderer.drawButton(this.canvas.width / 2 + 10, this.canvas.height / 2 - 20, 120, 40, '不抢');
            }
        }

        if (this.state === GAME_STATES.PLAYING && !this.players[this.currentIndex].isAI) {
            const player = this.players[0];
            const startX = this.canvas.width / 2 - (player.cards.length * CARD_OVERLAP) / 2;
            this.renderer.drawPlayerCards(player.cards, startX, this.canvas.height - CARD_HEIGHT - 80, this.selectedCards);
            this.renderer.drawButton(this.canvas.width / 2 - 130, this.canvas.height - 50, 120, 40, '出牌');
            this.renderer.drawButton(this.canvas.width / 2 + 10, this.canvas.height - 50, 120, 40, '不出');
        }

        if (this.state === GAME_STATES.GAME_OVER) {
            const msg = this.winner.isLandlord ? '地主获胜！' : '农民获胜！';
            this.renderer.drawGameOver(msg);
            this.renderer.drawButton(this.canvas.width / 2 - 60, this.canvas.height / 2 + 30, 120, 40, '再来一局');
        }
    }
}
