/**
 * 斗地主游戏入口文件
 * 初始化游戏并绑定事件监听器
 */
import { Game } from './game.js';

document.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('gameCanvas');
    const game = new Game(canvas);

    canvas.addEventListener('click', (event) => {
        const rect = canvas.getBoundingClientRect();
        const x = event.clientX - rect.left;
        const y = event.clientY - rect.top;
        game.handleClick(x, y);
    });

    document.addEventListener('keydown', (event) => {
        if (event.code === 'Space') {
            game.playSelected();
        }
        if (event.code === 'KeyP') {
            game.pass();
        }
        if (event.code === 'KeyR') {
            game.restart();
        }
    });
});
