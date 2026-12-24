[English](README.md) | **Türkçe**

# Openmers

**Belgeler: [docs.openmers.com/tr](https://docs.openmers.com/tr)**

B2C ve B2B için açık kaynak, kendi sunucunda çalıştırabileceğin ticaret altyapısı. Aynı kod kendi sunucunda (Node.js + SQLite) ve Cloudflare Workers'ta (D1, R2) çalışır.

> **Durum: erken geliştirme, v0.1.** Ürün, sepet, ödeme, sipariş, e-posta ve iade akışı iki hedefte de çalışıyor ve CI'da ikisinde de test ediliyor. iyzico ve Stripe kendi test ortamlarında, Resend gerçek bir hesapla denendi. Şimdiye kadar kimse gerçek mağaza çalıştırmadı: dene, ama henüz canlı mağaza açma.

## Dene

Node.js 22 veya üstü ile git gerekir.

```bash
npm create openmers-app magazam
```

Kaynağı indirir, kurar ve mağazayı nasıl başlatacağını yazar. Aynısı elle, pnpm 10 ile:

```bash
git clone https://github.com/openmers/openmers.git
cd openmers
pnpm install
pnpm start
```

http://localhost:3000/admin adresini aç ve sahip hesabını oluştur. Kurulum ülkeyi, para birimini ve dili sorar; ardından ilk satıştan önce kalanları gösterir: ürün, teslimat yöntemi, ödeme yöntemi. Mağaza http://localhost:3000 adresindedir.

`pnpm start` ilk çalıştırmada yeni anahtarlarla `.env` dosyasını oluşturur; veritabanını ve yüklenen dosyaları `data/` altında tutar. `pnpm backup` hepsini `backups/` altına kopyalar, mağaza çalışırken de; bir kopyayı başka bir bilgisayarda sakla. `pnpm restore backups/<klasör>` geri yükler. `.env` içindeki `OPENMERS_KEK` olmadan kayıtlı ödeme anahtarları okunamaz.

Güncellemek için: mağazayı durdur, sırayla `pnpm backup`, `git pull`, `pnpm install` ve `pnpm start` çalıştır. Veritabanı açılışta kendini yeni sürüme taşır.

## Yayına al

**Kendi sunucun.** `pnpm start` komutunu HTTPS sağlayan bir ters vekilin arkasında çalıştır ve `.env` içinde `OPENMERS_PUBLIC_URL` değerini gir. Caddy ve sürekli SQLite yedeği içeren Docker kurulumu için [deploy/docker](deploy/docker) klasörüne bak.

**Cloudflare.**

```bash
pnpm exec wrangler login
pnpm deploy:cloudflare magazam
```

Komut veritabanını, depolamayı ve kuyruğu oluşturur, mağazayı yayına alır ve adreslerini yazar. Admin, kendi sunucundaki gibi mağaza adresinin sonuna `/admin` yazınca açılır. Hemen aç: sahip hesabını ilk açan oluşturur. Güncellemek için aynı komutu yeniden çalıştır. Kendi alan adın için `apps/storefront` içindeki mağaza wrangler dosyasına `"routes": [{ "pattern": "shop.example.com", "custom_domain": true }]` ve `"workers_dev": true` ekle, `apps/api` içindekinde `OPENMERS_PUBLIC_URL` ve `OPENMERS_STOREFRONT_URL` değerlerine `https://shop.example.com` yaz ve yeniden yayına al. Gerçek mağazada Workers Paid planını kullan: ücretsiz plan istek başına 10 ms işlemci süresi verir, yoğun anda hata çıkar. D1 geçmişini kendi tutar: `pnpm exec wrangler d1 time-travel restore magazam --timestamp=<zaman>` 30 güne kadar geri döner.

## Neler çalışıyor

| Alan                                                                      | Durum                                       |
| ------------------------------------------------------------------------- | ------------------------------------------- |
| Katalog, arama, stok, fiyat, promosyon, sepet, ödeme adımı, sipariş, iade | İki hedefte de                              |
| Ödeme                                                                     | Stripe (kart), iyzico, havale, kapıda ödeme |
| E-posta                                                                   | Resend iki hedefte, SMTP yalnız Node.js'te  |
| Kanal, para birimi, dil                                                   | Tek kurulumda birden çok                    |
| Admin'deki sohbet asistanı                                                | Kendi OpenAI uyumlu model adresinle çalışır |
| SMS (sipariş mesajı, kapıda ödemede telefon doğrulama)                    | NetGSM, yalnız deneme ortamında denendi     |
| Kargo takibi                                                              | Bilinen firmaların takip sayfasına bağlantı |
| Sohbet asistanının mağazana özel yazdığı küçük uygulamalar                | Yeni; `workerd` ya da Workers Paid ister    |
| Kargo gönderisi, e-fatura ve pazaryeri entegrasyonları                    | Henüz yok                                   |

**Küçük uygulamalar.** Asistandan mağazada olmayan bir şey iste ("paketlenecek siparişler sayfası, düğmesi olsun, kim paketledi görünsün"). Asistan taslakta küçük bir uygulama yazar; neye izni olduğunu inceler, dener ve uygularsın. Kod mağazadan ayrı, internet ve dosya erişimi olmadan çalışır. Kendi sunucunda `bubblewrap` kur, `npm i --prefix ~/workerd workerd` çalıştır ve `.env` içindeki `OPENMERS_WORKERD` değerine `~/workerd/node_modules/@cloudflare/workerd-linux-64/bin/workerd` dosyasının tam yolunu yaz (ARM için `-linux-arm64`); Docker kullanıyorsan komuta `-f docker-compose.apps.yml` ekle (neyi gevşettiği ve Ubuntu için gereken ek adım dosyada yazar); Cloudflare'de API'nin wrangler dosyasındaki `worker_loaders` satırının başındaki çizgileri kaldır. Bunlar yoksa bu bölüm kapalı kalır.

Ödeme, e-posta ve SMS sağlayıcıları `store.config.ts` içinde sıralanan modüllerdir; her biri `packages/modules` altında bir pakettir.

## Depo yapısı

```
apps/                 api · storefront · admin · docs
packages/             core · contract · db · ui · tokens · theme-kit · app-sdk · app-bridge · test-utils
packages/modules/     ödeme ve e-posta sağlayıcıları
integration-tests/    api · core · race · contract · para akışı · yük · sohbet ajanı
deploy/               Docker + Litestream, Caddy, systemd
```

Hono, Drizzle, Zod, Better Auth, Astro ve React ile yazıldı.

## Katkı

Geliştirme kurulumu, komutlar ve kod kuralları [CONTRIBUTING.md](CONTRIBUTING.md) içindedir.

## Lisans

[MIT](LICENSE)
