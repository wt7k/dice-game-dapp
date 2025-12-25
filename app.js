// 1. 配置信息
// Remix 部署成功后获得的合约地址

const contractAddress = "0xDF98D7c985f0F0BE8B32a330d7bDC22b47f025eE"; 


// 粘贴您的合约 ABI (Application Binary Interface)
// ABI 是合约的说明书，告诉 JS 合约里有哪些函数可以调用。
// 获取方式：在 Remix 的编译页面 (Solidity Compiler)，点击最下方的 "ABI" 小按钮复制。
const contractABI = [
	{
		"inputs": [],
		"name": "deposit",
		"outputs": [],
		"stateMutability": "payable",
		"type": "function"
	},
	{
		"inputs": [],
		"stateMutability": "payable",
		"type": "constructor"
	},
	{
		"anonymous": false,
		"inputs": [
			{
				"indexed": false,
				"internalType": "address",
				"name": "player",
				"type": "address"
			},
			{
				"indexed": false,
				"internalType": "uint256",
				"name": "betAmount",
				"type": "uint256"
			},
			{
				"indexed": false,
				"internalType": "enum DiceGame.BetType",
				"name": "betType",
				"type": "uint8"
			},
			{
				"indexed": false,
				"internalType": "uint256",
				"name": "betValue",
				"type": "uint256"
			},
			{
				"indexed": false,
				"internalType": "uint256",
				"name": "diceNumber",
				"type": "uint256"
			},
			{
				"indexed": false,
				"internalType": "string",
				"name": "result",
				"type": "string"
			}
		],
		"name": "GameResult",
		"type": "event"
	},
	{
		"inputs": [
			{
				"internalType": "enum DiceGame.BetType",
				"name": "_betType",
				"type": "uint8"
			},
			{
				"internalType": "uint256",
				"name": "_betValue",
				"type": "uint256"
			}
		],
		"name": "playDice",
		"outputs": [],
		"stateMutability": "payable",
		"type": "function"
	},
	{
		"inputs": [],
		"name": "getBalance",
		"outputs": [
			{
				"internalType": "uint256",
				"name": "",
				"type": "uint256"
			}
		],
		"stateMutability": "view",
		"type": "function"
	},
	{
		"inputs": [],
		"name": "owner",
		"outputs": [
			{
				"internalType": "address",
				"name": "",
				"type": "address"
			}
		],
		"stateMutability": "view",
		"type": "function"
	}
];

// 2. 全局变量
let provider;
let signer;
let diceGameContract;
let myChart; 
// 【修改点1】将历史记录扩充为 6 位
let pnlHistory = [0, 0, 0, 0, 0, 0]; 
let gameLabels = ['Game 1', 'Game 2', 'Game 3', 'Game 4', 'Game 5', 'Game 6'];

// DOM 元素
const connectBtn = document.getElementById("connectBtn");
const playBtn = document.getElementById("playBtn");
const walletAddressLabel = document.getElementById("walletAddress");
const statusMessage = document.getElementById("statusMessage");
const betAmountInput = document.getElementById("betAmount");
const userBalanceSpan = document.getElementById("userBalance");
const gameModeRadios = document.getElementsByName("gameMode");
const guessInputArea = document.getElementById("guessInputArea");

// =================初始化图表=================
function initChart() {
    const ctx = document.getElementById('pnlChart').getContext('2d');
    myChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: gameLabels,
            datasets: [{
                label: '最近6局盈亏 (ETH)', // 更新标题
                data: pnlHistory,
                borderColor: '#4a90e2',
                backgroundColor: 'rgba(74, 144, 226, 0.1)',
                borderWidth: 2,
                tension: 0.3, 
                fill: true,
                pointBackgroundColor: function(context) {
                    var index = context.dataIndex;
                    var value = context.dataset.data[index];
                    return value >= 0 ? '#4caf50' : '#f44336';
                },
                pointRadius: 5
            }]
        },
        options: {
            responsive: true,
            plugins: { legend: { display: false } }, 
            scales: {
                y: { beginAtZero: true, grid: { color: '#f0f0f0' } },
                x: { grid: { display: false } }
            }
        }
    });
}

// =================UI 逻辑=================
function updateGuessUI() {
    let selectedMode;
    for (const radio of gameModeRadios) { if (radio.checked) { selectedMode = radio.value; break; } }
    
    let optionsHtml = "";
    if (selectedMode === "0") { 
        optionsHtml = `<label for="guessValue">猜测数字 (1-6):</label>
                        <select id="guessValue">
                            ${[1,2,3,4,5,6].map(n => `<option value="${n}">${n}</option>`).join('')}
                        </select>`;
    } else if (selectedMode === "1") { 
         optionsHtml = `<label for="guessValue">猜测大小:</label>
                        <select id="guessValue"><option value="0">小 (1-3)</option><option value="1">大 (4-6)</option></select>`;
    } else { 
         optionsHtml = `<label for="guessValue">猜测单双:</label>
                        <select id="guessValue"><option value="0">单数 (1,3,5)</option><option value="1">双数 (2,4,6)</option></select>`;
    }
    guessInputArea.innerHTML = optionsHtml;
}

// =================核心逻辑=================

async function refreshBalance() {
    if (signer) {
        const address = await signer.getAddress();
        const balance = await provider.getBalance(address);
        userBalanceSpan.innerText = parseFloat(ethers.utils.formatEther(balance)).toFixed(4);
    }
}

async function connectWallet() {
    if (typeof window.ethereum !== 'undefined') {
        try {
            updateStatus("正在连接 MetaMask...", "loading");
            await window.ethereum.request({ method: 'eth_requestAccounts' });
            
            provider = new ethers.providers.Web3Provider(window.ethereum);
            signer = provider.getSigner();
            
            const address = await signer.getAddress();
            walletAddressLabel.innerText = `已连接: ${address.substring(0, 6)}...${address.substring(38)}`;
            connectBtn.innerText = "已连接";
            connectBtn.disabled = true;
            playBtn.disabled = false;

            diceGameContract = new ethers.Contract(contractAddress, contractABI, signer);
            
            initChart();
            await refreshBalance(); 
            
            // 【修改点2】获取当前的区块高度
            // 我们只监听这个高度“之后”发生的事件，防止网页刷新时把旧账翻出来
            const currentBlock = await provider.getBlockNumber();
            listenForEvents(currentBlock);
            
            updateStatus("准备就绪，祝你好运！");

        } catch (error) {
            console.error(error);
            updateStatus("连接失败，请重试。", "error");
        }
    } else {
        updateStatus("请安装 MetaMask!", "error");
    }
}

async function playGame() {
    const betValueEth = betAmountInput.value;
    let selectedMode;
    for (const radio of gameModeRadios) { if (radio.checked) { selectedMode = radio.value; break; } }
    const guessValue = document.getElementById("guessValue").value;

    if (!betValueEth || betValueEth <= 0) {
        updateStatus("请输入有效金额！", "error"); return;
    }

    try {
        updateStatus("正在发起交易...", "loading");
        playBtn.disabled = true;

        const amountInWei = ethers.utils.parseEther(betValueEth.toString());
        
        const tx = await diceGameContract.playDice(selectedMode, guessValue, { 
            value: amountInWei,
            gasLimit: 300000 
        });
        
        updateStatus("交易已广播，等待开奖...", "loading");
        await tx.wait();

    } catch (error) {
        console.error(error);
        let msg = "交易失败";
        if (error.code === -32603) msg = "RPC错误：请在MetaMask中重置账户";
        else if (error.message && error.message.includes("insufficient funds")) msg = "余额不足！";
        
        updateStatus(msg, "error");
        playBtn.disabled = false;
    }
}

// 【修改点3】监听函数接收 startBlock 参数
function listenForEvents(startBlock) {
    // Ethers.js 事件回调的最后一个参数总是 event 对象，包含 blockNumber
    diceGameContract.on("GameResult", async (player, betAmount, betType, betValue, diceNumber, result, event) => {
        
        // 【核心修复】如果这个事件是旧区块里的，直接忽略，不执行UI更新
        if (event.blockNumber <= startBlock) {
            return; 
        }

        const currentAddress = await signer.getAddress();
        
        if (player.toLowerCase() === currentAddress.toLowerCase()) {
            const betEth = parseFloat(ethers.utils.formatEther(betAmount));
            let netProfit = 0;
            let resultText = "";
            let statusClass = "";

            if (result === "Win") {
                let multiplier = (betType === 0) ? 3 : 2; 
                netProfit = (betEth * multiplier) - betEth;
                resultText = `🎉 赢了！收益 +${netProfit.toFixed(4)} ETH`;
                statusClass = "win";
            } else {
                netProfit = -betEth;
                resultText = `😭 输了。损失 ${netProfit.toFixed(4)} ETH`;
                statusClass = "lose";
            }

            pnlHistory.shift();
            pnlHistory.push(netProfit);
            myChart.update();

            let guessDesc = betValue.toString();
            if (betType === 1) guessDesc = betValue == 0 ? "小" : "大";
            if (betType === 2) guessDesc = betValue == 0 ? "单" : "双";

            updateStatus(`[开出 ${diceNumber}] ${resultText}`, statusClass);
            
            playBtn.disabled = false;
            await refreshBalance();
        }
    });
}

function updateStatus(msg, type="") {
    statusMessage.innerText = msg;
    statusMessage.className = "status-message " + (type ? "status-"+type : "");
}

gameModeRadios.forEach(r => r.addEventListener('change', updateGuessUI));
updateGuessUI();
connectBtn.addEventListener("click", connectWallet);
playBtn.addEventListener("click", playGame);