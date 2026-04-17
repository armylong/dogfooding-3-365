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
        
        // 抢地主相关
        this.bidRound = 0;          // 当前抢地主轮次
        this.firstBidder = -1;      // 第一个叫地主的人
        this.currentBidder = -1;    // 当前正在决策的人
        this.hasBid = [false, false, false];  // 记录每个人是否叫过/抢过地主
        this.bidCount = 0;          // 叫/抢地主的次数
        this.lastBidIndex = -1;     // 最后一个叫/抢地主的人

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
        this.firstBidder = Math.floor(Math.random() * 3);
        this.currentBidder = this.firstBidder;
        this.currentIndex = this.firstBidder;
        this.landlordIndex = -1;
        this.lastPlay = null;
        this.lastPlayPlayer = -1;
        this.passCount = 0;
        this.selectedCards = [];
        this.hasBid = [false, false, false];
        this.bidCount = 0;
        this.lastBidIndex = -1;
        this.bidRound = 1;

        this._render();

        if (this.players[this.currentBidder].isAI) {
            setTimeout(() => this._aiBid(), 500);
        }
    }

    // 计算牌力值，用于AI判断是否抢地主
    _calculateHandStrength(player) {
        let strength = 0;
        const cards = player.cards;
        
        // 统计各牌值的数量
        const valueCount = {};
        for (const card of cards) {
            valueCount[card.value] = (valueCount[card.value] || 0) + 1;
        }
        
        // 大牌加分（2、A、K、Q、J）
        const highCards = [15, 14, 13, 12, 11]; // 2, A, K, Q, J
        for (const card of cards) {
            if (highCards.includes(card.value)) {
                strength += 2;
            }
        }
        
        // 王炸加分
        if (valueCount[16] && valueCount[17]) {
            strength += 10;
        } else if (valueCount[16] || valueCount[17]) {
            strength += 4; // 单王
        }
        
        // 炸弹加分
        for (const count of Object.values(valueCount)) {
            if (count === 4) {
                strength += 8;
            }
        }
        
        // 三张加分（可能组成三带一/二）
        for (const count of Object.values(valueCount)) {
            if (count === 3) {
                strength += 3;
            }
        }
        
        // 对子多加分（可能组成连对）
        let pairCount = 0;
        for (const count of Object.values(valueCount)) {
            if (count >= 2) {
                pairCount++;
            }
        }
        strength += pairCount;
        
        return strength;
    }

    _aiBid() {
        if (this.state !== GAME_STATES.BIDDING) return;

        const player = this.players[this.currentBidder];
        const strength = this._calculateHandStrength(player);
        
        // 牌力阈值
        const BID_THRESHOLD = 18;      // 叫地主阈值
        const GRAB_THRESHOLD = 15;     // 抢地主阈值（可以比叫地主低一点，因为已经有底牌诱惑）
        
        let shouldBid = false;
        
        if (this.bidCount === 0) {
            // 第一轮叫地主
            shouldBid = strength >= BID_THRESHOLD || Math.random() > 0.7;
        } else {
            // 抢地主：如果牌力不错或者想赌底牌，就抢
            // 如果已经有别人叫过，需要更谨慎
            shouldBid = strength >= GRAB_THRESHOLD || Math.random() > 0.8;
        }
        
        if (shouldBid) {
            this._handleBid(this.currentBidder, true);
        } else {
            this._handleBid(this.currentBidder, false);
        }
    }

    _handleBid(playerIndex, wantsToBid) {
        if (wantsToBid) {
            this.hasBid[playerIndex] = true;
            this.lastBidIndex = playerIndex;
            this.bidCount++;
        }
        
        // 检查是否结束抢地主
        if (this._shouldEndBidding(playerIndex, wantsToBid)) {
            if (this.lastBidIndex !== -1) {
                this._becomeLandlord(this.lastBidIndex);
            } else {
                // 没人叫地主，重新发牌
                this._restartDeal();
            }
            return;
        }
        
        // 下一个玩家
        this._nextBidder();
    }

    // 判断是否应该结束抢地主
    _shouldEndBidding(currentPlayer, wantedToBid) {
        // 如果连续两个人不叫，且已经有人叫过地主，结束
        if (!wantedToBid && this.bidCount > 0) {
            // 检查从lastBidIndex之后是否所有人都没叫
            let passCount = 0;
            let checkIndex = (this.lastBidIndex + 1) % 3;
            while (checkIndex !== this.currentBidder) {
                if (!this.hasBid[checkIndex]) {
                    passCount++;
                }
                checkIndex = (checkIndex + 1) % 3;
            }
            // 当前玩家也不叫
            passCount++;
            
            // 如果已经有两个人不叫了（包括当前），结束
            if (passCount >= 2) {
                return true;
            }
        }
        
        // 如果所有人都叫/抢过地主，结束
        if (this.bidCount >= 3) {
            return true;
        }
        
        // 如果转了一圈回到第一个叫地主的人，且他之前叫过，结束
        if (this.bidCount >= 2 && currentPlayer === this.lastBidIndex) {
            return true;
        }
        
        return false;
    }

    _nextBidder() {
        this.currentBidder = (this.currentBidder + 1) % 3;
        this.currentIndex = this.currentBidder;
        this._render();

        if (this.players[this.currentBidder].isAI) {
            setTimeout(() => this._aiBid(), 500);
        }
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

    // 没人叫地主时重新发牌
    _restartDeal() {
        // 重置游戏状态，重新发牌
        this.deck = new Deck();
        this.start();
    }

    handleClick(x, y) {
        if (this.state === GAME_STATES.WAITING) {
            if (this._isButtonClicked(x, y, this.canvas.width / 2 - 60, this.canvas.height / 2 - 20, 120, 40)) {
                this.start();
            }
            return;
        }

        if (this.state === GAME_STATES.BIDDING && !this.players[this.currentBidder].isAI) {
            const isFirstBid = this.bidCount === 0;
            const bidButtonText = isFirstBid ? '叫地主' : '抢地主';
            const noBidButtonText = isFirstBid ? '不叫' : '不抢';
            
            if (this._isButtonClicked(x, y, this.canvas.width / 2 - 130, this.canvas.height / 2 - 20, 120, 40)) {
                this._handleBid(this.currentBidder, true);
            } else if (this._isButtonClicked(x, y, this.canvas.width / 2 + 10, this.canvas.height / 2 - 20, 120, 40)) {
                this._handleBid(this.currentBidder, false);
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
        
        if (playerIndex === 0) {
            player.cards = player.cards.filter((_, i) => !this.selectedCards.includes(i));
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

    _findPlayableCards(player) {
        // 将牌从小到大排序（AI出牌策略：从小到大出）
        const sortedCards = [...player.cards].sort((a, b) => a.value - b.value);
        
        // 如果是自己先出牌（没有上家出牌或者上家出牌被自己压住后轮到自己）
        if (!this.lastPlay || this.lastPlayPlayer === this.currentIndex) {
            // 优先出组合牌型，最后出单张
            return this._findBestLeadingPlay(sortedCards);
        }

        // 需要压住上家的牌
        return this._findCardsToBeat(sortedCards, this.lastPlay, this.lastPlayType);
    }

    // 自己先出牌时，寻找最佳出牌（优先出组合牌）
    _findBestLeadingPlay(cards) {
        // 按牌值分组
        const groups = this._groupCardsByValue(cards);
        
        // 1. 尝试出顺子（5张及以上连续单牌）
        const straight = this._findSmallestStraight(cards);
        if (straight && straight.length >= 5) {
            return straight;
        }
        
        // 2. 尝试出连对（3对及以上连续对子）
        const straightPair = this._findSmallestStraightPair(groups);
        if (straightPair && straightPair.length >= 6) {
            return straightPair;
        }
        
        // 3. 尝试出三带二
        const tripleTwo = this._findTripleWithTwo(groups, cards);
        if (tripleTwo) {
            return tripleTwo;
        }
        
        // 4. 尝试出三带一
        const tripleOne = this._findTripleWithOne(groups, cards);
        if (tripleOne) {
            return tripleOne;
        }
        
        // 5. 尝试出三张
        const triple = this._findSmallestTriple(groups);
        if (triple) {
            return triple;
        }
        
        // 6. 尝试出对子
        const pair = this._findSmallestPair(groups);
        if (pair) {
            return pair;
        }
        
        // 7. 最后出单张（最小的）
        return [cards[0]];
    }

    // 按牌值分组
    _groupCardsByValue(cards) {
        const groups = {};
        for (const card of cards) {
            if (!groups[card.value]) {
                groups[card.value] = [];
            }
            groups[card.value].push(card);
        }
        return groups;
    }

    // 找最小的顺子
    _findSmallestStraight(cards) {
        const uniqueValues = [...new Set(cards.map(c => c.value))].sort((a, b) => a - b);
        if (uniqueValues.length < 5) return null;
        
        // 只考虑3-A的顺子（2和大小王不能参与顺子）
        const validValues = uniqueValues.filter(v => v <= 14);
        
        for (let i = 0; i <= validValues.length - 5; i++) {
            let straightLength = 1;
            for (let j = i + 1; j < validValues.length; j++) {
                if (validValues[j] === validValues[j - 1] + 1) {
                    straightLength++;
                } else {
                    break;
                }
            }
            if (straightLength >= 5) {
                // 找到最小的5张顺子
                const straightValues = validValues.slice(i, i + 5);
                return straightValues.map(v => cards.find(c => c.value === v));
            }
        }
        return null;
    }

    // 找最小的连对
    _findSmallestStraightPair(groups) {
        const pairValues = Object.keys(groups)
            .map(Number)
            .filter(v => groups[v].length >= 2 && v <= 14)
            .sort((a, b) => a - b);
        
        if (pairValues.length < 3) return null;
        
        for (let i = 0; i <= pairValues.length - 3; i++) {
            let consecutivePairs = 1;
            for (let j = i + 1; j < pairValues.length; j++) {
                if (pairValues[j] === pairValues[j - 1] + 1) {
                    consecutivePairs++;
                } else {
                    break;
                }
            }
            if (consecutivePairs >= 3) {
                const result = [];
                for (let k = i; k < i + 3; k++) {
                    result.push(groups[pairValues[k]][0], groups[pairValues[k]][1]);
                }
                return result;
            }
        }
        return null;
    }

    // 找最小的三张
    _findSmallestTriple(groups) {
        const tripleValues = Object.keys(groups)
            .map(Number)
            .filter(v => groups[v].length >= 3)
            .sort((a, b) => a - b);
        
        if (tripleValues.length === 0) return null;
        return groups[tripleValues[0]].slice(0, 3);
    }

    // 找最小的对子
    _findSmallestPair(groups) {
        const pairValues = Object.keys(groups)
            .map(Number)
            .filter(v => groups[v].length >= 2)
            .sort((a, b) => a - b);
        
        if (pairValues.length === 0) return null;
        return groups[pairValues[0]].slice(0, 2);
    }

    // 找三带一
    _findTripleWithOne(groups, cards) {
        const tripleValues = Object.keys(groups)
            .map(Number)
            .filter(v => groups[v].length >= 3)
            .sort((a, b) => a - b);
        
        if (tripleValues.length === 0) return null;
        
        // 找最小的单牌作为带牌
        const tripleValue = tripleValues[0];
        const kicker = cards.find(c => c.value !== tripleValue);
        if (!kicker) return null;
        
        return [...groups[tripleValue].slice(0, 3), kicker];
    }

    // 找三带二
    _findTripleWithTwo(groups, cards) {
        const tripleValues = Object.keys(groups)
            .map(Number)
            .filter(v => groups[v].length >= 3)
            .sort((a, b) => a - b);
        
        if (tripleValues.length === 0) return null;
        
        const tripleValue = tripleValues[0];
        const pairValues = Object.keys(groups)
            .map(Number)
            .filter(v => v !== tripleValue && groups[v].length >= 2)
            .sort((a, b) => a - b);
        
        if (pairValues.length === 0) return null;
        
        return [...groups[tripleValue].slice(0, 3), ...groups[pairValues[0]].slice(0, 2)];
    }

    // 寻找能压住上家牌的牌
    _findCardsToBeat(cards, lastPlay, lastType) {
        const groups = this._groupCardsByValue(cards);
        
        // 根据上家牌型寻找能压制的牌
        switch (lastType.type) {
            case 'single':
                return this._findSingleToBeat(cards, lastType.value);
            case 'pair':
                return this._findPairToBeat(groups, lastType.value);
            case 'triple':
                return this._findTripleToBeat(groups, lastType.value);
            case 'triple_one':
                return this._findTripleOneToBeat(groups, cards, lastType.value);
            case 'triple_two':
                return this._findTripleTwoToBeat(groups, lastType.value);
            case 'straight':
                return this._findStraightToBeat(cards, lastType);
            case 'straight_pair':
                return this._findStraightPairToBeat(groups, lastType);
            case 'bomb':
                return this._findBombToBeat(groups, lastType.value);
            default:
                return null;
        }
    }

    _findSingleToBeat(cards, minValue) {
        for (const card of cards) {
            if (card.value > minValue) {
                return [card];
            }
        }
        return null;
    }

    _findPairToBeat(groups, minValue) {
        const pairValues = Object.keys(groups)
            .map(Number)
            .filter(v => groups[v].length >= 2 && v > minValue)
            .sort((a, b) => a - b);
        
        if (pairValues.length === 0) return null;
        return groups[pairValues[0]].slice(0, 2);
    }

    _findTripleToBeat(groups, minValue) {
        const tripleValues = Object.keys(groups)
            .map(Number)
            .filter(v => groups[v].length >= 3 && v > minValue)
            .sort((a, b) => a - b);
        
        if (tripleValues.length === 0) return null;
        return groups[tripleValues[0]].slice(0, 3);
    }

    _findTripleOneToBeat(groups, cards, minValue) {
        const tripleValues = Object.keys(groups)
            .map(Number)
            .filter(v => groups[v].length >= 3 && v > minValue)
            .sort((a, b) => a - b);
        
        if (tripleValues.length === 0) return null;
        
        const tripleValue = tripleValues[0];
        const kicker = cards.find(c => c.value !== tripleValue);
        if (!kicker) return null;
        
        return [...groups[tripleValue].slice(0, 3), kicker];
    }

    _findTripleTwoToBeat(groups, minValue) {
        const tripleValues = Object.keys(groups)
            .map(Number)
            .filter(v => groups[v].length >= 3 && v > minValue)
            .sort((a, b) => a - b);
        
        if (tripleValues.length === 0) return null;
        
        const tripleValue = tripleValues[0];
        const pairValues = Object.keys(groups)
            .map(Number)
            .filter(v => v !== tripleValue && groups[v].length >= 2)
            .sort((a, b) => a - b);
        
        if (pairValues.length === 0) return null;
        
        return [...groups[tripleValue].slice(0, 3), ...groups[pairValues[0]].slice(0, 2)];
    }

    _findStraightToBeat(cards, lastType) {
        const uniqueValues = [...new Set(cards.map(c => c.value))]
            .filter(v => v <= 14)
            .sort((a, b) => a - b);
        
        if (uniqueValues.length < lastType.length) return null;
        
        for (let i = 0; i <= uniqueValues.length - lastType.length; i++) {
            const straightValues = uniqueValues.slice(i, i + lastType.length);
            // 检查是否连续
            let isConsecutive = true;
            for (let j = 1; j < straightValues.length; j++) {
                if (straightValues[j] !== straightValues[j - 1] + 1) {
                    isConsecutive = false;
                    break;
                }
            }
            if (isConsecutive && straightValues[straightValues.length - 1] > lastType.value) {
                return straightValues.map(v => cards.find(c => c.value === v));
            }
        }
        return null;
    }

    _findStraightPairToBeat(groups, lastType) {
        const pairValues = Object.keys(groups)
            .map(Number)
            .filter(v => groups[v].length >= 2 && v <= 14)
            .sort((a, b) => a - b);
        
        if (pairValues.length < lastType.length) return null;
        
        for (let i = 0; i <= pairValues.length - lastType.length; i++) {
            const consecutivePairs = pairValues.slice(i, i + lastType.length);
            // 检查是否连续
            let isConsecutive = true;
            for (let j = 1; j < consecutivePairs.length; j++) {
                if (consecutivePairs[j] !== consecutivePairs[j - 1] + 1) {
                    isConsecutive = false;
                    break;
                }
            }
            if (isConsecutive && consecutivePairs[consecutivePairs.length - 1] > lastType.value) {
                const result = [];
                for (const v of consecutivePairs) {
                    result.push(groups[v][0], groups[v][1]);
                }
                return result;
            }
        }
        return null;
    }

    _findBombToBeat(groups, minValue) {
        const bombValues = Object.keys(groups)
            .map(Number)
            .filter(v => groups[v].length === 4 && v > minValue)
            .sort((a, b) => a - b);
        
        if (bombValues.length === 0) return null;
        return groups[bombValues[0]];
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
        // 重置抢地主状态
        this.bidRound = 0;
        this.firstBidder = -1;
        this.currentBidder = -1;
        this.hasBid = [false, false, false];
        this.bidCount = 0;
        this.lastBidIndex = -1;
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
            if (!this.players[this.currentBidder].isAI) {
                const isFirstBid = this.bidCount === 0;
                const bidButtonText = isFirstBid ? '叫地主' : '抢地主';
                const noBidButtonText = isFirstBid ? '不叫' : '不抢';
                this.renderer.drawButton(this.canvas.width / 2 - 130, this.canvas.height / 2 - 20, 120, 40, bidButtonText);
                this.renderer.drawButton(this.canvas.width / 2 + 10, this.canvas.height / 2 - 20, 120, 40, noBidButtonText);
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
