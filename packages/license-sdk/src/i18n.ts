/**
 * SDK i18n — per master spec §8.13:
 *   "Desktop SDK: user-facing strings the SDK itself shows (activation
 *    errors, the Lock/Wipe notice in Section 8.12) should also be localized
 *    — ship the same message catalog (or a trimmed subset) with the SDK,
 *    keyed off the OS locale or the user's saved Aegis preference."
 *
 * The SDK shows user-facing messages in two places:
 *   1. Activation/validation errors (e.g., "License expired", "Max activations
 *      reached", "License revoked")
 *   2. The Lock/Wipe notice (e.g., "This installation has been locked.
 *      Contact support.")
 *
 * This module provides localized strings for 5 locales (en/fr/ar/ru/zh-Hans).
 * The host app can override the locale or pass custom messages.
 */

export type SdkLocale = 'en' | 'fr' | 'ar' | 'ru' | 'zh-Hans';

export interface SdkMessages {
  // Activation errors
  activationSuccess: string;
  activationFailed: string;
  activationMaxReached: string;
  activationLicenseRevoked: string;
  activationLicenseSuspended: string;
  activationLicenseExpired: string;
  activationLicenseBanned: string;
  activationInvalidFingerprint: string;
  activationRateLimited: string;
  // Heartbeat
  heartbeatSuccess: string;
  heartbeatFailed: string;
  heartbeatOfflineGrace: string;
  heartbeatGraceExpired: string;
  // Lock/Wipe
  lockNotice: string;
  wipeNotice: string;
  unlockNotice: string;
  // General
  networkError: string;
  certificateInvalid: string;
  clockRollbackDetected: string;
}

const MESSAGES: Record<SdkLocale, SdkMessages> = {
  en: {
    activationSuccess: 'License activated successfully.',
    activationFailed: 'Activation failed. Please check your license key.',
    activationMaxReached: 'All seats for this license are in use. Deactivate a machine first.',
    activationLicenseRevoked: 'This license has been revoked. Contact support.',
    activationLicenseSuspended: 'This license is suspended (payment issue). Update your billing.',
    activationLicenseExpired: 'This license has expired. Renew to continue.',
    activationLicenseBanned: 'This license has been banned for tamper violations.',
    activationInvalidFingerprint: 'Machine fingerprint mismatch. Re-activate on this machine.',
    activationRateLimited: 'Too many activation attempts. Please try again later.',
    heartbeatSuccess: 'License verified.',
    heartbeatFailed: 'Could not verify license. Check your connection.',
    heartbeatOfflineGrace: 'Offline — using cached license. Will retry.',
    heartbeatGraceExpired: 'Offline grace period expired. Connect to the internet to continue.',
    lockNotice: 'This installation has been locked. Contact support to resolve.',
    wipeNotice: 'License state has been reset. Re-activate to continue. Contact support if you believe this is an error.',
    unlockNotice: 'Your installation has been unlocked. Full functionality restored.',
    networkError: 'Network error. Please check your connection.',
    certificateInvalid: 'License certificate verification failed. Re-activate your license.',
    clockRollbackDetected: 'System clock appears to have been moved backward. Please correct your system time.',
  },
  fr: {
    activationSuccess: 'Licence activée avec succès.',
    activationFailed: 'Échec de l\'activation. Vérifiez votre clé de licence.',
    activationMaxReached: 'Toutes les places sont utilisées. Désactivez une machine d\'abord.',
    activationLicenseRevoked: 'Cette licence a été révoquée. Contactez le support.',
    activationLicenseSuspended: 'Cette licence est suspendue (problème de paiement).',
    activationLicenseExpired: 'Cette licence a expiré. Renouvelez pour continuer.',
    activationLicenseBanned: 'Cette licence a été bannie pour falsification.',
    activationInvalidFingerprint: 'Empreinte machine incorrecte. Réactivez sur cette machine.',
    activationRateLimited: 'Trop de tentatives. Réessayez plus tard.',
    heartbeatSuccess: 'Licence vérifiée.',
    heartbeatFailed: 'Impossible de vérifier la licence. Vérifiez votre connexion.',
    heartbeatOfflineGrace: 'Hors ligne — licence en cache. Nouvelle tentative.',
    heartbeatGraceExpired: 'Délai de grâce expiré. Connectez-vous à internet.',
    lockNotice: 'Cette installation a été verrouillée. Contactez le support.',
    wipeNotice: 'État de licence réinitialisé. Réactivez pour continuer.',
    unlockNotice: 'Installation déverrouillée. Fonctionnalité complète restaurée.',
    networkError: 'Erreur réseau. Vérifiez votre connexion.',
    certificateInvalid: 'Échec de vérification du certificat. Réactivez votre licence.',
    clockRollbackDetected: 'L\'horloge système a été reculée. Corrigez l\'heure.',
  },
  ar: {
    activationSuccess: 'تم تفعيل الترخيص بنجاح.',
    activationFailed: 'فشل التفعيل. تحقق من مفتاح الترخيص.',
    activationMaxReached: 'جميع المقاعد مستخدمة. ألغِ تفعيل جهاز أولاً.',
    activationLicenseRevoked: 'تم إلغاء هذا الترخيص. تواصل مع الدعم.',
    activationLicenseSuspended: 'هذا الترخيص موقوف (مشكلة في الدفع).',
    activationLicenseExpired: 'انتهت صلاحية هذا الترخيص. جدده للمتابعة.',
    activationLicenseBanned: 'تم حظر هذا الترخيص للتلاعب.',
    activationInvalidFingerprint: 'بصمة الجهاز غير متطابقة. أعد التفعيل.',
    activationRateLimited: 'محاولات كثيرة. حاول لاحقاً.',
    heartbeatSuccess: 'تم التحقق من الترخيص.',
    heartbeatFailed: 'تعذر التحقق من الترخيص. تحقق من اتصالك.',
    heartbeatOfflineGrace: 'غير متصل — استخدام الترخيص المخزن.',
    heartbeatGraceExpired: 'انتهت فترة السماح. اتصل بالإنترنت للمتابعة.',
    lockNotice: 'تم قفل هذا التثبيت. تواصل مع الدعم.',
    wipeNotice: 'تمت إعادة تعيين حالة الترخيص. أعد التفعيل للمتابعة.',
    unlockNotice: 'تم فتح قفل التثبيت. تمت استعادة الوظائف الكاملة.',
    networkError: 'خطأ في الشبكة. تحقق من اتصالك.',
    certificateInvalid: 'فشل التحقق من الشهادة. أعد تفعيل ترخيصك.',
    clockRollbackDetected: 'يبدو أن ساعة النظام تم تعديلها للوراء. صحح الوقت.',
  },
  ru: {
    activationSuccess: 'Лицензия активирована.',
    activationFailed: 'Ошибка активации. Проверьте ключ лицензии.',
    activationMaxReached: 'Все места заняты. Деактивируйте другое устройство.',
    activationLicenseRevoked: 'Лицензия отозвана. Обратитесь в поддержку.',
    activationLicenseSuspended: 'Лицензия приостановлена (проблема с оплатой).',
    activationLicenseExpired: 'Срок действия лицензии истёк. Продлите.',
    activationLicenseBanned: 'Лицензия заблокирована за вмешательство.',
    activationInvalidFingerprint: 'Несовпадение отпечатка. Реактивируйте.',
    activationRateLimited: 'Слишком много попыток. Повторите позже.',
    heartbeatSuccess: 'Лицензия проверена.',
    heartbeatFailed: 'Не удалось проверить лицензию. Проверьте подключение.',
    heartbeatOfflineGrace: 'Автономный режим — кэшированная лицензия.',
    heartbeatGraceExpired: 'Льготный период истёк. Подключитесь к интернету.',
    lockNotice: 'Установка заблокирована. Обратитесь в поддержку.',
    wipeNotice: 'Состояние лицензии сброшено. Реактивируйте для продолжения.',
    unlockNotice: 'Блокировка снята. Полная функциональность восстановлена.',
    networkError: 'Сетевая ошибка. Проверьте подключение.',
    certificateInvalid: 'Проверка сертификата не удалась. Реактивируйте.',
    clockRollbackDetected: 'Системные часы переведены назад. Исправьте время.',
  },
  'zh-Hans': {
    activationSuccess: '许可证激活成功。',
    activationFailed: '激活失败。请检查您的许可证密钥。',
    activationMaxReached: '所有席位已用完。请先停用一台设备。',
    activationLicenseRevoked: '此许可证已被吊销。请联系支持。',
    activationLicenseSuspended: '此许可证已暂停（付款问题）。',
    activationLicenseExpired: '此许可证已过期。请续订。',
    activationLicenseBanned: '此许可证因篡改被封禁。',
    activationInvalidFingerprint: '设备指纹不匹配。请在此设备上重新激活。',
    activationRateLimited: '尝试次数过多。请稍后重试。',
    heartbeatSuccess: '许可证已验证。',
    heartbeatFailed: '无法验证许可证。请检查连接。',
    heartbeatOfflineGrace: '离线 — 使用缓存的许可证。',
    heartbeatGraceExpired: '宽限期已过。请连接互联网。',
    lockNotice: '此安装已被锁定。请联系支持。',
    wipeNotice: '许可证状态已重置。请重新激活以继续。',
    unlockNotice: '安装已解锁。完整功能已恢复。',
    networkError: '网络错误。请检查连接。',
    certificateInvalid: '证书验证失败。请重新激活许可证。',
    clockRollbackDetected: '系统时钟似乎被回拨。请更正系统时间。',
  },
};

/**
 * Get messages for a locale. Falls back to English.
 */
export function getSdkMessages(locale: SdkLocale = 'en'): SdkMessages {
  return MESSAGES[locale] ?? MESSAGES.en;
}

/**
 * Detect the locale from the OS / browser.
 * Used by the SDK on first launch before the user's preference is known.
 */
export function detectLocale(): SdkLocale {
  if (typeof navigator !== 'undefined') {
    const lang = navigator.language.toLowerCase();
    if (lang.startsWith('ar')) return 'ar';
    if (lang.startsWith('fr')) return 'fr';
    if (lang.startsWith('ru')) return 'ru';
    if (lang.startsWith('zh')) return 'zh-Hans';
  }
  if (typeof process !== 'undefined' && process.env) {
    const envLang = (process.env.LANG ?? process.env.LC_ALL ?? '').toLowerCase();
    if (envLang.startsWith('ar')) return 'ar';
    if (envLang.startsWith('fr')) return 'fr';
    if (envLang.startsWith('ru')) return 'ru';
    if (envLang.startsWith('zh')) return 'zh-Hans';
  }
  return 'en';
}
