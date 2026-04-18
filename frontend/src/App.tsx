import { useState, useEffect } from 'react';
import { setupWalletSelector } from '@near-wallet-selector/core';
import { setupModal } from '@near-wallet-selector/modal-ui';
import { setupNearWallet } from '@near-wallet-selector/near-wallet';
import { Contract } from 'near-api-js';
import './index.css';

// ⚠️ ПОЗЖЕ замените на адрес вашего задеплоенного контракта в Testnet
const CONTRACT_ID = 'giftflow.your-account.testnet';

// Интерфейс для контекста кошелька
interface WalletContext {
  selector: any;
  modal: any;
  contract: any; // any, т.к. методы добавляются динамически
  account: any;
}

function App() {
  const [walletCtx, setWalletCtx] = useState<WalletContext | null>(null);
  const [amount, setAmount] = useState('1');
  const [message, setMessage] = useState('');
  const [giftLink, setGiftLink] = useState('');
  const [status, setStatus] = useState('');
  const [claimKey, setClaimKey] = useState('');
  const [claimStatus, setClaimStatus] = useState('');

  // 1. Инициализация селектора кошельков при загрузке
  useEffect(() => {
    const initWallet = async () => {
      try {
        const selector = await setupWalletSelector({
          network: 'testnet',
          modules: [setupNearWallet() as any],
        });
        
        const modal = setupModal(selector, { contractId: CONTRACT_ID });
        setWalletCtx({ selector, modal, contract: null, account: null });
      } catch (err) {
        console.error('Ошибка инициализации:', err);
        setStatus('❌ Ошибка подключения к NEAR');
      }
    };
    initWallet();
  }, []);

  // 2. Подключение кошелька
  const connectWallet = async () => {
    if (!walletCtx?.modal) return;
    try {
      await walletCtx.modal.show();
      const wallet = await walletCtx.selector.wallet();
      const account = await wallet.account();

      // Создаём экземпляр контракта
      // @ts-ignore - near-api-js инжектит методы динамически, TS их не видит заранее
      const contract = new Contract(account.connection.account(CONTRACT_ID), CONTRACT_ID, {
        viewMethods: ['get_gift'],
        changeMethods: ['create_gift', 'claim'],
      });

      setWalletCtx({ ...walletCtx, contract, account });
      setStatus('✅ Кошелёк подключён!');
    } catch (err: any) {
      setStatus(`❌ ${err.message || 'Ошибка подключения'}`);
    }
  };

  // 3. Создание подарка
  const createGift = async () => {
    if (!walletCtx?.contract || !walletCtx.account) {
      return setStatus('⚠️ Сначала подключите кошелёк');
    }
    setStatus('⏳ Создание подарка...');
    try {
      const secretKey = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
      const yoctoAmount = (parseFloat(amount) * 1e24).toString();
      
      // @ts-ignore
      await walletCtx.contract.create_gift(
        { secret_key: secretKey, message: message || 'Без сообщения', days_valid: 7 },
        { gas: '30000000000000', attachedDeposit: yoctoAmount }
      );

      const claimUrl = `${window.location.origin}?claim=${secretKey}`;
      setGiftLink(claimUrl);
      setStatus('✅ Подарок создан! Отправьте ссылку получателю.');
    } catch (err: any) {
      setStatus(`❌ Ошибка: ${err.message || JSON.stringify(err)}`);
    }
  };

  // 4. Получение подарка
  const claimGift = async () => {
    if (!walletCtx?.contract || !claimKey) return;
    setClaimStatus('⏳ Забираю подарок...');
    try {
      // @ts-ignore
      await walletCtx.contract.claim({ secret_key: claimKey }, { gas: '30000000000000' });
      setClaimStatus('🎉 NEAR успешно переведён на ваш кошелёк!');
    } catch (err: any) {
      setClaimStatus(`❌ Ошибка: ${err.message || JSON.stringify(err)}`);
    }
  };

  // 5. Проверка статуса подарка
  const checkGift = async () => {
    if (!walletCtx?.contract || !claimKey) return;
    setStatus('🔍 Проверка...');
    try {
      // @ts-ignore
      const gift = await walletCtx.contract.get_gift({ secret_key: claimKey });
      if (gift) {
        setStatus(`📦 Подарок от ${gift.sender}\nСумма: ${gift.amount}\nСообщение: ${gift.message}\nПолучен: ${gift.claimed ? '✅' : '❌'}`);
      } else {
        setStatus('❓ Подарок не найден');
      }
    } catch (err: any) {
      setStatus(`❌ Ошибка: ${err.message}`);
    }
  };

  // Автоподстановка ключа из URL ?claim=...
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const key = params.get('claim');
    if (key) {
      setClaimKey(key);
      setClaimStatus('🔑 Ключ найден в ссылке! Подключите кошелёк и нажмите "Забрать"');
    }
  }, []);

  return (
    <div>
      <h1>🎁 GiftFlow</h1>
      <p style={{color: '#64748b'}}>Отправляйте NEAR по ссылке</p>

      {!walletCtx?.account ? (
        <div className="card">
          <button onClick={connectWallet}>🔐 Подключить NEAR кошелёк</button>
        </div>
      ) : (
        <div className="connected">👤 {walletCtx.account.accountId}</div>
      )}

      <div className="card">
        <h2>✨ Создать подарок</h2>
        <input type="number" placeholder="Сумма в NEAR" value={amount} onChange={e => setAmount(e.target.value)} min="0.001" step="0.1" />
        <input type="text" placeholder="Сообщение" value={message} onChange={e => setMessage(e.target.value)} />
        <button onClick={createGift} disabled={!walletCtx?.account}>🎁 Создать ссылку</button>
        {giftLink && <div className="link-box">🔗 {giftLink}</div>}
      </div>

      <div className="card">
        <h2>🎉 Забрать подарок</h2>
        <input type="text" placeholder="Ключ подарка" value={claimKey} onChange={e => setClaimKey(e.target.value)} />
        <div style={{display: 'flex', gap: '0.5rem'}}>
          <button onClick={claimGift} disabled={!claimKey || !walletCtx?.account}>🚀 Забрать</button>
          <button onClick={checkGift} disabled={!claimKey} style={{background: '#64748b'}}>👁 Проверить</button>
        </div>
        {claimStatus && <div className={`status ${claimStatus.includes('❌') ? 'error' : 'success'}`}>{claimStatus}</div>}
      </div>

      {status && <div className={`status ${status.includes('❌') ? 'error' : status.includes('⏳') ? 'info' : 'success'}`}>{status}</div>}
    </div>
  );
}

export default App;