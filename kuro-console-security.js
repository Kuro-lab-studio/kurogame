/*
 * KURO Console Security
 * Shared self-XSS warning for all HTML pages served by the KURO Lab Worker.
 */
(() => {
  "use strict";

  if (typeof window === "undefined" || !window.console) return;

  const key = "__KURO_CONSOLE_SECURITY__";
  const current = window[key];
  if (current && current.loaded) return;

  window[key] = {
    ...(current && typeof current === "object" ? current : {}),
    version: "20261201-discordtype1",
    loaded: true
  };

  const log = window.console.log ? window.console.log.bind(window.console) : null;
  if (!log) return;

  log(
    "%cSTOP! / 警告",
    "color: #ffffff; background-color: #d90000; font-size: 48px; font-weight: 900; padding: 12px 24px; border: 3px solid #ffffff; letter-spacing: 2px;"
  );

  log(
    "%c【セキュリティ警告：不正アクセスおよびアカウント乗っ取りの防止】\n\n" +
    "%cこの機能（開発者ツール／コンソール）は、システムのデバッグおよび開発業務を目的とした%c【管理者専用領域】%cです。\n\n" +
    "第三者からの指示や誘導に従い、この画面に不明なスクリプトやコードを貼り付けて実行する行為は%c極めて危険%cです。\n" +
    "「無料アイテムの付与」「チート・裏技の有効化」「アカウントの認証」などを謳う案内は、%cすべて悪意ある攻撃者による詐欺（セルフXSS攻撃）%cです。\n\n" +
    "%c■ 発生する重大なリスク：\n" +
    "・ログイン情報および認証トークンの窃取による%cアカウントの完全な乗っ取り\n" +
    "%c・保有データ、アイテム、通貨の不正な移動および消失\n" +
    "・お客様のアカウントを踏み台とした、他のユーザーへのスパム送信や犯罪行為への悪用\n\n" +
    "%c■ 利用規約および法的措置について：\n" +
    "%c当サービスのシステムに対する不正な操作、解析、または脆弱性を突く行為は利用規約により固く禁じられています。\n" +
    "不正行為が確認された場合、%c事前の通知なくアカウントの永久凍結（BAN）措置%cを講じるとともに、悪質なケースについては%c関係機関への通報および法的措置%cを検討いたします。\n\n" +
    "%c正当な開発目的以外の理由でこの画面を開いている場合は、速やかにこのウィンドウを閉じてください。",
    "font-size: 16px; color: #ffe1e1; line-height: 1.85; background-color: #1a0000; padding: 15px; border-left: 5px solid #ff0000;",
    "font-size: 16px; color: #ffe1e1; line-height: 1.8;",
    "font-size: 17px; color: #ff5555; font-weight: 800;",
    "font-size: 16px; color: #ffe1e1; line-height: 1.8;",
    "font-size: 17px; color: #ff5555; font-weight: 800; text-decoration: underline;",
    "font-size: 16px; color: #ffe1e1; line-height: 1.8;",
    "font-size: 17px; color: #ffc04d; font-weight: 800;",
    "font-size: 18px; color: #ffffff; font-weight: 900; text-decoration: underline; line-height: 2;",
    "font-size: 16px; color: #ff7777; font-weight: 800;",
    "font-size: 16px; color: #ffe1e1; line-height: 1.8;",
    "font-size: 18px; color: #ffffff; font-weight: 900; text-decoration: underline; line-height: 2;",
    "font-size: 16px; color: #ffe1e1; line-height: 1.8;",
    "font-size: 17px; color: #ff5555; font-weight: 800;",
    "font-size: 17px; color: #ff5555; font-weight: 800;",
    "font-size: 16px; color: #ffaaaa; font-weight: 800; line-height: 1.9;"
  );

  log(
    "%c[SECURITY NOTICE]\n" +
    "This browser feature is intended for developers only. If someone told you to copy-paste something here to enable a hidden feature or hack an account, it is a scam and will give them access to your account. Unauthorized access or manipulation of this service is strictly prohibited under our Terms of Service.",
    "font-size: 14px; color: #aab0bb; line-height: 1.7; padding-top: 8px;"
  );
})();
