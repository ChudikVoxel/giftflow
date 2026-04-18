// Импорт необходимых модулей NEAR SDK v5
use near_sdk::borsh::{BorshDeserialize, BorshSerialize};
use near_sdk::{env, near, AccountId, Promise, NearToken};
use near_sdk::store::LookupMap;
use serde::{Serialize, Deserialize};

// ============================================================================
// СТРУКТУРА ПОДАРКА
// ============================================================================
// Важно: Добавлен Clone, чтобы избежать ошибок "use of moved value" в Rust
#[derive(BorshDeserialize, BorshSerialize, Serialize, Deserialize, Clone)]
#[serde(crate = "near_sdk::serde")]
pub struct Gift {
    pub sender: AccountId,       // Кто отправил
    pub amount: NearToken,       // Сумма в NEAR (тип NearToken для SDK v5)
    pub message: String,         // Текст сообщения
    pub expires_at: u64,         // Время истечения (в наносекундах)
    pub claimed: bool,           // Флаг: получен ли подарок
}

// ============================================================================
// ОСНОВНОЙ КОНТРАКТ
// ============================================================================
// Важно: Используем #[near(contract_state)] вместо устаревшего #[near_bindgen]
#[near(contract_state)]
pub struct GiftFlow {
    // Хранилище: ключ (секретная ссылка) -> данные подарка
    // Используем новый модуль store::LookupMap из SDK v5
    gifts: LookupMap<String, Gift>,
    owner: AccountId,
}

// ============================================================================
// РЕАЛИЗАЦИЯ DEFAULT (ОБЯЗАТЕЛЬНО ДЛЯ LookupMap В SDK v5)
// ============================================================================
// LookupMap не имеет значения по умолчанию, поэтому реализуем вручную
impl Default for GiftFlow {
    fn default() -> Self {
        Self {
            // "g" - это префикс ключа в хранилище блокчейна (любая буква)
            gifts: LookupMap::new(b"g"),
            owner: env::signer_account_id(),
        }
    }
}

// ============================================================================
// МЕТОДЫ КОНТРАКТА
// ============================================================================
// Важно: Используем #[near] вместо #[near_bindgen] для блока impl
#[near]
impl GiftFlow {
    
    /// 🎁 СОЗДАТЬ ПОДАРОК
    /// #[payable] разрешает прикреплять NEAR к вызову функции
    #[payable]
    pub fn create_gift(&mut self, secret_key: String, message: String, days_valid: u8) {
        // Получаем сумму, которую прикрепил пользователь
        let amount = env::attached_deposit();
        
        // Проверка: минимальная сумма 0.001 NEAR (в yoctoNEAR)
        assert!(
            amount >= NearToken::from_yoctonear(1_000_000_000_000_000_000), 
            "Минимум 0.001 NEAR"
        );

        // Вычисляем время истечения: текущее время + количество дней
        let expires_at = env::block_timestamp() + (days_valid as u64) * 86_400_000_000_000;
        
        // Создаем и сохраняем подарок в хранилище
        self.gifts.insert(secret_key, Gift {
            sender: env::signer_account_id(),
            amount,
            message,
            expires_at,
            claimed: false,
        });
    }

    /// 🎉 ЗАБРАТЬ ПОДАРОК (функция для получателя)
    pub fn claim(&mut self, secret_key: String) {
        // Получаем подарок по ключу (.clone() создаёт копию данных)
        let mut gift = self.gifts
            .get(&secret_key)
            .expect("Подарок не найден")
            .clone();
        
        // Проверка 1: не забрали ли уже
        assert!(!gift.claimed, "Подарок уже получен!");
        
        // Проверка 2: не истёк ли срок
        assert!(env::block_timestamp() <= gift.expires_at, "Срок действия истёк");

        // Помечаем как полученный
        gift.claimed = true;
        
        // 🔥 ВАЖНО: .clone() здесь, чтобы избежать ошибки "use of moved value"
        // Мы сохраняем обновлённую версию в блокчейн, но оставляем копию для перевода
        self.gifts.insert(secret_key, gift.clone());

        // Переводим средства тому, кто вызвал функцию (получателю)
        let _ = Promise::new(env::signer_account_id()).transfer(gift.amount);
    }

    /// 👁 ПРОСМОТР СТАТУСА (бесплатный view-метод, не меняет блокчейн)
    pub fn get_gift(&self, secret_key: String) -> Option<Gift> {
        // get() возвращает ссылку, .cloned() создаёт копию для возврата
        self.gifts.get(&secret_key).cloned()
    }
}