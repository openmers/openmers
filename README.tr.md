[English](README.md) | **Türkçe**

# OpenMers

Açık kaynak, kendi sunucunda çalıştırılabilen B2C + B2B ticaret altyapısı. Aynı kod tabanı iki hedefe yöneliktir: Cloudflare Workers (D1, R2) ve kendi sunucun (Node.js + SQLite).

> **Durum: erken geliştirme, canlı kullanıma hazır değil.** Katalog, sepet, ödeme adımı, sipariş, iade, admin ve vitrin hem Node.js + SQLite hem Cloudflare Workers + D1 üzerinde çalışıyor; çekirdek entegrasyon testleri iki veritabanında da koşuyor. Cloudflare'de e-posta henüz çalışmıyor (SMTP yalnız Node.js'te). Henüz sürüm yok.

## Genel bakış

- **Çekirdek model:** yaygın çok kanallı ticaret kavramlarını (kanal, katalog, stok, sipariş) izler.
- **Üç genişletme katmanı:** çekirdek; built-in app'ler (süreç içi, derlemeye giren modüller); tak-çalıştır app'ler (dışarıda çalışan, admin'den kurulan).
- **Teknoloji:** Hono (RPC + `hc`), Drizzle (SQLite), Zod, Better Auth; Astro vitrin; React admin.
- **Çalışan sağlayıcılar:** iyzico ödeme (test ortamında denendi), havale, kapıda ödeme, SMTP e-posta (yalnız Node.js). Sırada Stripe ve Resend var.
- **Lisans:** MIT.

## Depo yapısı

```
apps/                 api · storefront · admin
packages/
  core/ contract/ db/ ui/ tokens/ theme-kit/ app-sdk/ app-bridge/ test-utils/ ...
  modules/            built-in app'ler (ödeme, kargo, fatura, İYS, ...)
  plugins/            depoyla gelen tak-çalıştır app'ler (pixel, erp)
  themes/             varsayılan tema
integration-tests/    api · core · race · contract
deploy/               Docker + Litestream, Caddy, systemd
```

## Yol haritası

1. Tek akışı iki hedefte uçtan uca tamamlamak: ürün, sepet, gerçek ödeme, sipariş, e-posta, iade (Stripe ve iyzico, Resend).
2. Ödeme ve e-posta modüllerini tek genişletme arayüzünden yüklemek.
3. Para akışı için CI'da uçtan uca testler ve yük testi.
4. v0.1 sürümü.

## Başlarken

Kurulum, komutlar ve kod kuralları [CONTRIBUTING.md](CONTRIBUTING.md) içindedir.

## Lisans

[MIT](LICENSE)
