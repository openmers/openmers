/** What each call of the Shop API does, in English and Turkish; `docs-api.ts` stops when one is missing. */
export const SHOP_CALLS: Record<string, readonly [en: string, tr: string]> = {
  health: ["Whether the API answers.", "API'nin yanıt verip vermediği."],
  "apps.code": [
    "The code of an app's part, for the worker it runs in.",
    "Uygulama bölümünün worker içinde çalışan kodu.",
  ],
  "apps.items": [
    "Variants with their current name, price and stock.",
    "Varyantların güncel adı, fiyatı ve stok durumu.",
  ],
  "apps.run": [
    "Runs a function an app opened to visitors.",
    "Uygulamanın ziyaretçiye açtığı bir işlevi çalıştırır.",
  ],
  "apps.view": [
    "What an app's part shows first, with its first data.",
    "Uygulama bölümünün ilk görünüşü ve ilk verisi.",
  ],
  "account.auth.signUp": [
    "Creates an account and sends a confirmation e-mail. Always answers `ok`, so nobody learns who has an account.",
    "Hesap oluşturur ve onay e-postası gönderir. Kimin hesabı olduğu anlaşılmasın diye hep `ok` döner.",
  ],
  "account.auth.verifyEmail": [
    "Confirms the address with the token from the e-mail.",
    "E-postadaki kodla adresi onaylar.",
  ],
  "account.auth.resendVerification": [
    "Sends the confirmation e-mail again.",
    "Onay e-postasını yeniden gönderir.",
  ],
  "account.auth.signIn": [
    "Signs in and sets the session cookie `om_s`.",
    "Oturum açar ve `om_s` çerezini yazar.",
  ],
  "account.auth.signOut": ["Ends the session.", "Oturumu kapatır."],
  "account.auth.requestPasswordReset": [
    "Sends a link for a new password. Always answers `ok`.",
    "Yeni parola bağlantısı gönderir. Hep `ok` döner.",
  ],
  "account.auth.confirmPasswordReset": [
    "Sets the new password with the token from the e-mail.",
    "E-postadaki kodla yeni parolayı kaydeder.",
  ],
  "account.auth.changePassword": [
    "Changes the password and ends every other session.",
    "Parolayı değiştirir ve diğer oturumları kapatır.",
  ],
  "account.me": ["The signed-in customer.", "Oturumdaki müşteri."],
  "account.updateProfile": ["Changes the customer's name.", "Müşterinin adını değiştirir."],
  "account.requestDeletion": ["Asks for the account to be deleted.", "Hesabın silinmesini ister."],
  "account.cancelDeletion": ["Takes that request back.", "Silme isteğini geri alır."],
  "account.exportData": [
    "Everything the shop keeps about the customer.",
    "Mağazanın müşteri hakkında sakladığı her şey.",
  ],
  "account.addresses.list": ["Saved addresses.", "Kayıtlı adresler."],
  "account.addresses.create": ["Saves an address.", "Adres kaydeder."],
  "account.addresses.update": ["Changes a saved address.", "Kayıtlı adresi değiştirir."],
  "account.addresses.delete": ["Deletes a saved address.", "Kayıtlı adresi siler."],
  "account.addresses.setDefault": [
    "Makes an address the default for delivery or billing.",
    "Adresi varsayılan teslimat veya fatura adresi yapar.",
  ],
  "account.company.get": [
    "The customer's companies and roles.",
    "Müşterinin şirketleri ve rolleri.",
  ],
  "account.company.apply": ["Applies for a company account.", "Şirket hesabı için başvurur."],
  "account.company.approvals.list": [
    "Orders of the company that wait for approval, and the customer's own requests.",
    "Şirketin onay bekleyen siparişleri ve müşterinin kendi istekleri.",
  ],
  "account.company.approvals.decide": [
    "Approves or declines a waiting order.",
    "Bekleyen bir siparişi onaylar ya da reddeder.",
  ],
  "account.company.approvals.resume": [
    "Makes the order the buyer's cart again after the answer, or takes back one that still waits.",
    "Yanıttan sonra siparişi yeniden müşterinin sepeti yapar ya da hâlâ bekleyen isteği geri alır.",
  ],
  "account.credit.get": [
    "Store credit the customer can spend.",
    "Müşterinin harcayabileceği mağaza bakiyesi.",
  ],
  "account.credit.history": ["How the store credit came about.", "Mağaza bakiyesinin hareketleri."],
  "account.giftCards.redeem": [
    "Turns a gift card code into store credit.",
    "Hediye kartı kodunu mağaza bakiyesine çevirir.",
  ],
  "account.consent.get": [
    "Whether the customer takes marketing mail.",
    "Müşterinin pazarlama e-postasına izin verip vermediği.",
  ],
  "account.consent.set": ["Changes that choice.", "Bu tercihi değiştirir."],
  "account.consent.setWhatsapp": [
    "Turns messages on WhatsApp on or off; turning them on needs a number with its country code.",
    "WhatsApp mesajlarını açar veya kapatır. Açmak için ülke kodlu numara gerekir.",
  ],
  "account.consent.setSms": [
    "Turns news by SMS on or off; turning it on needs a number with its country code.",
    "SMS ile haberleri açar veya kapatır. Açmak için ülke kodlu numara gerekir.",
  ],
  "account.consent.unsubscribe": [
    "Unsubscribes with the token of a mail, without signing in.",
    "Oturum açmadan, e-postadaki kodla abonelikten çıkarır.",
  ],
  "account.consent.confirm": [
    "Confirms a subscription with the token of a mail.",
    "E-postadaki kodla aboneliği onaylar.",
  ],
  "catalog.post": ["One blog post.", "Bir blog yazısı."],
  "catalog.posts": ["Blog posts, newest first.", "Blog yazıları, en yenisi önce."],
  "catalog.postTag": ["A blog tag with its posts.", "Bir blog etiketi ve yazıları."],
  "catalog.channelInfo": [
    "Languages, currencies, brand and settings of the shop. Read it first.",
    "Mağazanın dilleri, para birimleri, markası ve ayarları. Önce bunu okuyun.",
  ],
  "catalog.offers": [
    "The live sales tools, such as an announcement banner.",
    "Yayındaki satış araçları, örneğin duyuru şeridi.",
  ],
  "offers.preview": [
    "One sales tool by its id, live or not, for a preview.",
    "Kimliği verilen satış aracı. Yayında olmasa da önizleme için gelir.",
  ],
  "offers.signUp": [
    "Signs an e-mail address up in a pop-up and answers with a code of its own.",
    "Açılır penceredeki e-posta adresini kaydeder ve ona özel bir kod verir.",
  ],
  "offers.after": [
    "The product offered on the page of an order right now, if any.",
    "Sipariş sayfasında şu an önerilen ürün. Yoksa boş gelir.",
  ],
  "offers.answer": [
    "Takes or refuses that product. A yes puts it into the cart with its discount.",
    "O ürünü kabul veya reddeder. Kabul edilen ürün indirimiyle sepete girer.",
  ],
  "offers.record": [
    "Counts that a sales tool was seen, clicked or closed.",
    "Satış aracının görüldüğünü, tıklandığını veya kapatıldığını sayar.",
  ],
  "catalog.place": [
    "What a short address shows: a product or a collection.",
    "Kısa bir adresin gösterdiği ürün veya koleksiyon.",
  ],
  "catalog.list": [
    "Products of the shop or a collection, page by page.",
    "Mağazanın veya bir koleksiyonun ürünleri, sayfa sayfa.",
  ],
  "catalog.facets": [
    "Filter values with the number of products behind each.",
    "Filtre değerleri ve her birindeki ürün sayısı.",
  ],
  "catalog.search": ["Products that match a text.", "Bir metinle eşleşen ürünler."],
  "catalog.related": ["Products shown beside a product.", "Bir ürünün yanında gösterilen ürünler."],
  "catalog.product": ["Everything a product page shows.", "Ürün sayfasının gösterdiği her şey."],
  "catalog.collection": [
    "A collection with its parent and children.",
    "Koleksiyon, üst ve alt koleksiyonlarıyla.",
  ],
  "catalog.page": ["A published content page.", "Yayındaki bir içerik sayfası."],
  "catalog.menu": [
    "A menu with finished links. An unknown one is empty.",
    "Bağlantıları hazır bir menü. Bilinmeyen menü boş döner.",
  ],
  "catalog.legalPages": [
    "Pages for terms, privacy and the like.",
    "Koşullar ve gizlilik gibi yasal sayfalar.",
  ],
  "catalog.resolveSlug": [
    "The current slug of a renamed product or collection.",
    "Adı değişen ürün veya koleksiyonun güncel adresi.",
  ],
  "catalog.redirect": ["Where an old address leads.", "Eski bir adresin nereye gittiği."],
  "catalog.pageRedirect": [
    "Where the merchant sends visitors of an address that shows a page.",
    "Sayfa gösteren bir adresin ziyaretçilerinin mağaza tarafından nereye yönlendirildiği.",
  ],
  "catalog.feed": ["Products for shopping feeds.", "Alışveriş akışları için ürünler."],
  "catalog.sitemap": ["Addresses for the sitemap.", "Site haritası için adresler."],
  "cart.get": [
    "The visitor's cart, or `null`. Reading creates nothing.",
    "Ziyaretçinin sepeti veya `null`. Okumak sepet oluşturmaz.",
  ],
  "cart.followMarket": [
    "Moves the cart to the currency of the request.",
    "Sepeti isteğin para birimine geçirir.",
  ],
  "cart.addLine": [
    "Adds a variant, and creates the cart if there is none.",
    "Varyant ekler, sepet yoksa oluşturur.",
  ],
  "cart.addMany": [
    "Adds lines of `sku,quantity`, for quick orders.",
    "Hızlı sipariş için `sku,adet` satırlarını ekler.",
  ],
  "cart.addLines": ["Adds several variants at once.", "Birden çok varyantı birlikte ekler."],
  "cart.updateLine": ["Sets the quantity of a line.", "Satırın adedini değiştirir."],
  "cart.removeLine": ["Takes a line out.", "Satırı çıkarır."],
  "cart.applyCoupon": ["Adds a coupon code.", "Kupon kodu ekler."],
  "cart.removeCoupon": ["Takes a coupon code off.", "Kupon kodunu kaldırır."],
  "cart.setShippingMethod": [
    "Chooses one of the cart's `shippingOptions`.",
    "Sepetteki `shippingOptions` listesinden birini seçer.",
  ],
  "cart.setTip": ["Sets a tip where the shop takes one.", "Mağaza kabul ediyorsa bahşiş ekler."],
  "cart.setPickup": [
    "Chooses pickup, which needs a name instead of an address.",
    "Mağazadan teslimi seçer, adres yerine ad ister.",
  ],
  "cart.setAddress": [
    "Sets the delivery and billing address. Shipping options and tax follow from it.",
    "Teslimat ve fatura adresini yazar. Kargo seçenekleri ve vergi buna göre hesaplanır.",
  ],
  "checkout.reserve": [
    "Orders the cart and says how to pay. Needs the header `Idempotency-Key`.",
    "Sepeti siparişe çevirir ve ödemenin nasıl yapılacağını söyler. `Idempotency-Key` başlığı ister.",
  ],
  "checkout.fields": [
    "Questions apps add to the order form.",
    "Uygulamaların sipariş formuna eklediği sorular.",
  ],
  "checkout.requestApproval": [
    "Sends the cart to the company's approvers instead of ordering it.",
    "Sepeti sipariş etmek yerine şirketin onaylayanlarına gönderir.",
  ],
  "checkout.cart": [
    "The cart at the prices of one of the customer's companies.",
    "Müşterinin bir şirketinin fiyatlarıyla sepet.",
  ],
  "checkout.return": [
    "What became of the payment, for the page the provider returns to.",
    "Sağlayıcının döndüğü sayfa için ödemenin sonucu.",
  ],
  "checkout.handoff.issue": [
    "A code that carries the session into a web view.",
    "Oturumu bir web görünümüne taşıyan kod.",
  ],
  "checkout.handoff.redeem": [
    "Takes that session over. Works once.",
    "O oturumu devralır. Bir kez çalışır.",
  ],
  "orders.list": ["The customer's orders.", "Müşterinin siparişleri."],
  "orders.get": ["One order of the customer.", "Müşterinin bir siparişi."],
  "orders.guest": [
    "An order by the token in its link, without signing in.",
    "Bağlantıdaki kodla, oturum açmadan sipariş.",
  ],
  "orders.sendLink": [
    "Mails a guest the link to an order.",
    "Misafire siparişin bağlantısını gönderir.",
  ],
  "orders.cancel": [
    "Cancels an order while the shop still allows it.",
    "Mağaza hâlâ izin veriyorsa siparişi iptal eder.",
  ],
  "orders.document": [
    "A document of an order, ready to print.",
    "Siparişin yazdırmaya hazır belgesi.",
  ],
  "reorder.apply": [
    "Puts the items of an old order into the cart.",
    "Eski siparişin ürünlerini sepete koyar.",
  ],
  "downloads.list": [
    "Files and gift cards that came with an order.",
    "Siparişle gelen dosyalar ve hediye kartları.",
  ],
  "downloads.claim": ["A short-lived link to one file.", "Bir dosyanın kısa süreli bağlantısı."],
  "returns.request": ["Asks to return items of an order.", "Siparişteki ürünler için iade ister."],
  "returns.list": ["Returns of an order.", "Siparişin iadeleri."],
  "returns.settings": ["The shop's rules for returns.", "Mağazanın iade kuralları."],
  "uploads.create": [
    "A ticket to upload an image for a personalized item.",
    "Kişiselleştirilen ürün için görsel yükleme izni.",
  ],
  "uploads.confirm": ["Checks the uploaded image.", "Yüklenen görseli kontrol eder."],
  "reviews.summaries": [
    "Number and average of reviews for several products.",
    "Birden çok ürünün yorum sayısı ve ortalaması.",
  ],
  "reviews.list": ["Published reviews of a product.", "Bir ürünün yayındaki yorumları."],
  "reviews.create": ["Sends a review.", "Yorum gönderir."],
  "wishlist.list": ["The customer's wishlist.", "Müşterinin favorileri."],
  "wishlist.add": ["Adds a product to it.", "Favorilere ürün ekler."],
  "wishlist.remove": ["Takes a product off it.", "Favorilerden ürün çıkarır."],
  "backInStock.status": [
    "Whether a sold out variant takes requests.",
    "Tükenen varyant için haber isteği alınıp alınmadığı.",
  ],
  "backInStock.subscribe": ["Asks for a mail when it is back.", "Stoğa girince e-posta ister."],
  "blogComments.list": ["Comments on a post.", "Bir yazının yorumları."],
  "blogComments.create": ["Sends a comment.", "Yorum gönderir."],
  "visits.record": [
    "Counts a page view, without cookies.",
    "Sayfa görüntülemesini çerezsiz sayar.",
  ],
  "visits.link": ["Follows a short marketing link.", "Kısa pazarlama bağlantısını izler."],
  "lock.open": ["Opens a closed shop with its password.", "Kapalı mağazayı parolayla açar."],
  "lock.check": [
    "Whether a visitor may enter a closed shop.",
    "Ziyaretçinin kapalı mağazaya girip giremeyeceği.",
  ],
}
