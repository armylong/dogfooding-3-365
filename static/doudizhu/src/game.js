import { Deck } from './deck.js';
import { Player } from './player.js';
import { Renderer } from './renderer.js';
import { CardValidator } from './validator.js';
import { COLORS, GAME_STATES, CARD_WIDTH, CARD_HEIGHT, CARD_OVERLAP } from './config.js';

export class Game {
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
        this.bidders = [];
        this.lastBidder = -1;

        this._init();
    }

    _init() {
        this.canvas.width = 1000;
        this.canvas.height = 700;
        this._render();
    }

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
        this.landlordIndex = -1;
        this.lastPlay = null;
        this.lastPlayPlayer = -1;
        this.passCount = 0;
        this.selectedCards = [];
        this.bidRound = 0;
        this.bidders = [];
        this.lastBidder = -1;

        this._render();

        if (this.players[this.currentIndex].isAI) {
            setTimeout(() => this._aiBid(), 500);
        }
    }

    /**
     * 计算玩家牌力 - 用于AI决策是否抢地主
     * 评分规则：
     * - 大牌加分：A(14)及以上每张+3分，Q(12)及以上每张+2分
     * - 牌型加分：炸弹+10分，三张+4分，对子+1分
     */
    _calculateCardPower(player) {
        let power = 0;
        const counts = {};
        for (const card of player.cards) {
            counts[card.value] = (counts[card.value] || 0) + 1;
            if (card.value >= 14) power += 3;
            if (card.value >= 12) power += 2;
        }
        for (const count of Object.values(counts)) {
            if (count === 4) power += 10;
            if (count === 3) power += 4;
            if (count === 2) power += 1;
        }
        return power;
    }

    /**
     * AI叫地主/抢地主决策逻辑
     * 根据牌力和当前叫地主情况动态决定概率
     */
    _aiBid() {
        if (this.state !== GAME_STATES.BIDDING) return;

        const player = this.players[this.currentIndex];
        const power = this._calculateCardPower(player);
        const hasSomeoneBid = this.bidders.length > 0;
        
        let bidChance;
        if (power >= 25) {
            bidChance = 0.9;
        } else if (power >= 18) {
            bidChance = hasSomeoneBid ? 0.6 : 0.75;
        } else if (power >= 12) {
            bidChance = hasSomeoneBid ? 0.2 : 0.4;
        } else {
            bidChance = hasSomeoneBid ? 0.05 : 0.15;
        }

        const shouldBid = Math.random() < bidChance;
        
        if (shouldBid) {
            this._bid(this.currentIndex);
        } else {
            this._passBid();
        }
    }

    /**
     * 叫地主/抢地主操作
     */
    _bid(index) {
        this.bidders.push(index);
        this.lastBidder = index;
        this._nextBidder();
    }

    /**
     * 不叫/不抢操作
     */
    _passBid() {
        this._nextBidder();
    }

    /**
     * 流转到下一个叫地主的玩家
     * 支持多轮抢地主，直到决出最终地主
     */
    _nextBidder() {
        const nextIndex = (this.currentIndex + 1) % 3;
        
        if (this.bidders.length > 0 && nextIndex === this.bidders[0] && this.bidders.length === 1) {
            if ((this.currentIndex + 2) % 3 !== this.bidders[0] && !this.bidders.includes((this.currentIndex + 2) % 3)) {
                this.currentIndex = nextIndex;
                this._render();
                if (this.players[this.currentIndex].isAI) {
                    setTimeout(() => this._aiBid(), 500);
                }
                return;
            }
        }

        if (nextIndex === this.lastBidder && this.bidders.length > 0) {
            this._becomeLandlord(this.lastBidder);
            return;
        }

        if (!this.bidders.includes(nextIndex) || this.bidders.length === 0) {
            this.currentIndex = nextIndex;
            this._render();
            if (this.players[this.currentIndex].isAI) {
                setTimeout(() => this._aiBid(), 500);
            }
            return;
        }

        if (this.bidders.length === 0) {
            this.start();
            return;
        }

        this._becomeLandlord(this.lastBidder);
    }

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

    handleClick(x, y) {
        if (this.state === GAME_STATES.WAITING) {
            if (this._isButtonClicked(x, y, this.canvas.width / 2 - 60, this.canvas.height / 2 - 20, 120, 40)) {
                this.start();
            }
            return;
        }

        if (this.state === GAME_STATES.BIDDING && !this.players[this.currentIndex].isAI) {
            if (this._isButtonClicked(x, y, this.canvas.width / 2 - 130, this.canvas.height / 2 - 20, 120, 40)) {
                this._bid(this.currentIndex);
            } else if (this._isButtonClicked(x, y, this.canvas.width / 2 + 10, this.canvas.height / 2 - 20, 120, 40)) {
                this._passBid();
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

    _isButtonClicked(x, y, bx, by, bw, bh) {
        return x >= bx && x <= bx + bw && y >= by && y <= by + bh;
    }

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

    _nextPlayer() {
        this.currentIndex = (this.currentIndex + 1) % 3;
        this._render();

        if (this.players[this.currentIndex].isAI) {
            setTimeout(() => this._aiPlay(), 800);
        }
    }

    /**
     * AI出牌主逻辑
     * 找到可以出的牌并打出，找不到就不出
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
     * 查找AI可以打出的牌
     * - 优先从小牌开始找（从小到大出牌）
     * - 第一轮出牌时优先出组合牌型
     */
    _findPlayableCards(player) {
        const sortedCards = [...player.cards].sort((a, b) => a.value - b.value);
        
        if (!this.lastPlay || this.lastPlayPlayer === this.currentIndex) {
            return this._findBestFirstPlay(sortedCards);
        }

        for (let i = 0; i < sortedCards.length; i++) {
            for (let j = i + 1; j <= sortedCards.length; j++) {
                const cards = sortedCards.slice(i, j);
                const type = CardValidator.getType(cards);
                if (type && CardValidator.canBeat(cards, type, this.lastPlay, this.lastPlayType)) {
                    return cards;
                }
            }
        }

        return null;
    }

    /**
     * 寻找最优首发牌型
     * 优先级：三带一 > 三张 > 对子 > 顺子 > 最小单张
     * 目的：优先把小牌组合打出去，避免最后剩单张小牌
     */
    _findBestFirstPlay(cards) {
        const counts = {};
        for (const card of cards) {
            counts[card.value] = (counts[card.value] || 0) + 1;
        }

        for (let i = 0; i < cards.length; i++) {
            const card = cards[i];
            if (counts[card.value] === 3) {
                const tripleCards = cards.filter(c => c.value === card.value);
                const kicker = cards.find(c => c.value !== card.value);
                if (kicker) {
                    return [...tripleCards, kicker];
                }
                return tripleCards;
            }
        }

        for (let i = 0; i < cards.length; i++) {
            const card = cards[i];
            if (counts[card.value] === 2) {
                return cards.filter(c => c.value === card.value);
            }
        }

        const straight = this._findStraight(cards);
        if (straight) {
            return straight;
        }

        return [cards[0]];
    }

    /**
     * 在手牌中查找顺子组合
     * 从最长的顺子开始找
     */
    _findStraight(cards) {
        const uniqueValues = [...new Set(cards.map(c => c.value))].sort((a, b) => a - b).filter(v => v <= 14);
        
        for (let len = uniqueValues.length; len >= 5; len--) {
            for (let start = 0; start <= uniqueValues.length - len; start++) {
                const subValues = uniqueValues.slice(start, start + len);
                if (CardValidator._isConsecutive(subValues)) {
                    return cards.filter(c => subValues.includes(c.value)).sort((a, b) => a.value - b.value);
                }
            }
        }
        return null;
    }

    _gameOver(winnerIndex) {
        this.state = GAME_STATES.GAME_OVER;
        this.winner = this.players[winnerIndex];
        this._render();
    }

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
        this._render();
    }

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
                const bidText = this.bidders.length > 0 ? '抢地主' : '叫地主';
                const passText = this.bidders.length > 0 ? '不抢' : '不叫';
                this.renderer.drawButton(this.canvas.width / 2 - 130, this.canvas.height / 2 - 20, 120, 40, bidText);
                this.renderer.drawButton(this.canvas.width / 2 + 10, this.canvas.height / 2 - 20, 120, 40, passText);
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
