const { connect, keyStores, KeyPair } = require('near-api-js');
const fs = require('fs');
const path = require('path');

// --- НАСТРОЙКИ ---
const ACCOUNT_ID = "giftflow.testnet";
// 👇 ВСТАВЬ СЮДА СВОЙ ПРИВАТНЫЙ КЛЮЧ С ТЕЛЕФОНА (начинается на ed25519:)
const PRIVATE_KEY = "ed25519:5E6PgHw3sS4Ds8ubpS2j7cbXkP7QijXtonStB98S3uj8fnrdKCei4R6B8QChwMPuYGcHiNzqigR67HibfkmL1FWX"; 
const WASM_PATH = path.join(__dirname, "contract", "target", "wasm32-unknown-unknown", "release", "giftflow_contract.wasm");

async function deploy() {
    console.log("🚀 Начинаем деплой контракта...");
    
    // Подключаемся к Testnet через альтернативную ноду
    const keyStore = new keyStores.InMemoryKeyStore();
    const keyPair = KeyPair.fromString(PRIVATE_KEY);
    await keyStore.setKey("testnet", ACCOUNT_ID, keyPair);

    const config = {
        networkId: "testnet",
        keyStore,
        // 👇 АЛЬТЕРНАТИВНЫЕ НОДЫ (если одна не работает, раскомментируй другую)
        nodeUrl: "https://testnet-rpc.monarx.com",
        // nodeUrl: "https://testnet-rpc.monarx.com",
        // nodeUrl: "https://rpc.testnet.aurora.dev",
        walletUrl: "https://testnet.mynearwallet.com/",
        helperUrl: "https://helper.testnet.near.org",
        explorerUrl: "https://testnet.nearblocks.io",
    };

    const near = await connect(config);
    const account = await near.account(ACCOUNT_ID);

    // Проверяем наличие WASM
    if (!fs.existsSync(WASM_PATH)) {
        console.error(`❌ Файл контракта не найден: ${WASM_PATH}`);
        console.error("Выполни в папке contract: cargo build --target wasm32-unknown-unknown --release");
        return;
    }

    const data = fs.readFileSync(WASM_PATH);

    try {
        // 1. Деплой контракта
        console.log("📤 Отправка транзакции деплоя...");
        const result = await account.deployContract(data);
        console.log("✅ УСПЕШНО! Контракт задеплоен.");
        console.log("🔗 Хеш транзакции:", result.transaction.hash);
        console.log(`🌐 Проверить: https://testnet.nearblocks.io/txns/${result.transaction.hash}`);
        
        // 2. Инициализация (вызов new)
        console.log("⚙️ Инициализация контракта (вызов new)...");
        await account.functionCall({
            contractId: ACCOUNT_ID,
            methodName: 'new',
            args: {},
            gas: '100000000000000', // 100 TeraGas
            attachedDeposit: '0'
        });
        console.log("🎉 Контракт полностью готов к работе!");
        console.log(`🔍 Проверить в эксплорере: https://testnet.nearblocks.io/account/${ACCOUNT_ID}`);
    } catch (e) {
        console.error("❌ Ошибка:", e.message || e);
        if (e.message?.includes('ECONNRESET') || e.message?.includes('timeout')) {
            console.error("\n💡 Совет: если ошибка повторяется, открой deploy.js и замени nodeUrl на другую из списка:");
            console.error("   https://testnet-rpc.monarx.com");
            console.error("   https://rpc.testnet.aurora.dev");
            console.error("   https://near-testnet.api.pagoda.co/rpc/v1");
        }
    }
}

deploy();