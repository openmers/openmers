import type { TemplateTexts } from "./types"

/** Turkish starting texts, written for a shop that sells to consumers in Turkey (law no. 6502). */
export const TR: TemplateTexts = {
  "distance-sales": {
    title: "Mesafeli satış sözleşmesi",
    bodyMd: `## 1. Taraflar
**Satıcı:** {{seller}}
**Adres:** {{address}}
**Telefon:** {{phone}}
**E-posta:** {{email}}
**MERSİS / vergi no:** {{tax_id}}

**Alıcı:** {{buyer_name}}
**Adres:** {{billing_address}}
**Telefon:** {{buyer_phone}}
**E-posta:** {{buyer_email}}

## 2. Konu ve dayanak
Bu sözleşme, Alıcının Satıcıya ait internet sitesinden elektronik ortamda sipariş ettiği ürünlerin satışını ve teslimini düzenler. Taraflar hakkında 6502 sayılı Tüketicinin Korunması Hakkında Kanun ve Mesafeli Sözleşmeler Yönetmeliği uygulanır.

## 3. Ürün, fiyat ve ödeme
**Sipariş:** {{order_number}}, {{order_date}}
**Ürünler:** {{order_items}}
**Kargo ücreti:** {{shipping_fee}}
**Vergiler dahil toplam:** {{order_total}}
**Ödeme şekli:** {{payment_method}}

Alıcı, siparişi onayladığında bu tutarı ödemeyi kabul eder.

## 4. Teslimat
**Teslimat adresi:** {{shipping_address}}

Ürün bu adrese kargo ile gönderilir. Teslim süresi hiçbir durumda siparişten itibaren 30 günü aşamaz; aşarsa Alıcı sözleşmeden dönebilir. Ürün Alıcıya ulaşana kadar doğan kayıp ve hasardan Satıcı sorumludur.

Ürünün teslimi imkânsız hale gelirse Satıcı bunu öğrendiği günden itibaren 3 gün içinde Alıcıya bildirir ve aldığı tüm ödemeyi bildirimden itibaren en geç 14 gün içinde geri öder.

## 5. Cayma hakkı
Alıcı, ürünü teslim aldığı günden itibaren {{days}} gün içinde gerekçe göstermeden ve ceza ödemeden sözleşmeden cayabilir. Bunun için süre dolmadan {{return_steps}} yeterlidir.

Alıcı, cayma bildiriminden sonra 10 gün içinde ürünü geri gönderir. Satıcı, cayma bildirimini aldıktan sonra 14 gün içinde teslimat masrafları dahil tahsil ettiği tutarı, Alıcının ödeme yaptığı yöntemle ve tek seferde iade eder. Satıcı iade için bir kargo firması belirlemediyse Alıcıdan iade kargo ücreti istenmez.

{{return_fees}}

## 6. Cayma hakkının kullanılamayacağı ürünler
Yönetmeliğin 15. maddesinde sayılan ürünlerde cayma hakkı yoktur. Örneğin: Alıcının isteğine göre hazırlanan kişiye özel ürünler, çabuk bozulan ürünler, teslimden sonra ambalajı açılan ve sağlık ya da hijyen açısından iadesi uygun olmayan ürünler, anında teslim edilen dijital içerik.

## 7. Ayıplı ürün
Ürün ayıplı çıkarsa Alıcı, kanundan doğan haklarını (ücretsiz onarım, ayıpsız benzeriyle değişim, bedelde indirim, sözleşmeden dönme) kullanabilir.

## 8. Şikâyet ve uyuşmazlık
Alıcı şikâyetlerini {{email}} adresine iletebilir. Uyuşmazlıklarda, kanundaki parasal sınırlara göre Alıcının yerleşim yerindeki veya alışverişin yapıldığı yerdeki tüketici hakem heyeti ya da tüketici mahkemesi yetkilidir.

## 9. Yürürlük
Alıcı siparişi onayladığında bu sözleşme kurulmuş olur. Sözleşmenin bir kopyası sipariş onayı e-postasıyla Alıcıya gönderilir.
`,
  },
  "pre-information": {
    title: "Ön bilgilendirme formu",
    bodyMd: `Bu form, siparişi onaylamadan önce bilmeniz gerekenleri açıklar. Ürünler, vergiler dahil fiyatlar, kargo ücreti ve toplam tutar ödeme sayfasında gösterilir.

## Satıcı
**Unvan:** {{seller}}
**Adres:** {{address}}
**Telefon:** {{phone}}
**E-posta:** {{email}}
**MERSİS / vergi no:** {{tax_id}}

## Ürün ve fiyat
Ürünün temel özellikleri ürün sayfasında yazar. Ödeme sayfasındaki toplam, tüm vergiler ve kargo dahil ödeyeceğiniz tutardır. Bunun dışında bir masraf doğarsa siparişten önce ayrıca gösterilir.

## Ödeme ve teslimat
Kullanabileceğiniz ödeme yöntemleri ödeme sayfasında listelenir. Ürün, yazdığınız adrese kargo ile en geç 30 gün içinde teslim edilir.

## Cayma hakkı
Ürünü teslim aldığınız günden itibaren {{days}} gün içinde hiçbir gerekçe göstermeden cayabilirsiniz. Bunun için {{return_steps}} yeterlidir. Ödediğiniz tutar, bildiriminizden sonra 14 gün içinde aynı ödeme yöntemiyle geri verilir. Satıcı iade için bir kargo firması belirlemediyse sizden iade kargo ücreti istenmez.

{{return_fees}}

## Cayma hakkı olmayan ürünler
Kişiye özel hazırlanan, çabuk bozulan, ambalajı açıldığında hijyen nedeniyle iadesi uygun olmayan ürünlerde ve anında teslim edilen dijital içerikte cayma hakkı yoktur.

## Şikâyet ve başvuru
Şikâyetlerinizi {{email}} adresine iletebilirsiniz. Çözülmeyen uyuşmazlıklarda tüketici hakem heyetine veya tüketici mahkemesine başvurabilirsiniz.
`,
  },
  privacy: {
    title: "Gizlilik politikası ve KVKK aydınlatma metni",
    bodyMd: `Bu metin, 6698 sayılı Kişisel Verilerin Korunması Kanunu (KVKK) uyarınca kişisel verilerinizi nasıl işlediğimizi açıklar.

## Veri sorumlusu
{{seller}}, {{address}}, {{email}}

## Hangi verileri işliyoruz
- Kimlik ve iletişim: ad, soyad, e-posta, telefon, adres
- Sipariş ve ödeme: aldığınız ürünler, tutar, ödeme yöntemi, fatura bilgileri. Kart bilgileriniz bizde saklanmaz, ödeme kuruluşu tarafından işlenir.
- Kullanım: sitede gezilen sayfalar, cihaz türü ve çerezler

## Neden ve hangi hukuki sebeple
- Siparişi hazırlamak, göndermek, iade almak: sözleşmenin kurulması ve ifası
- Fatura kesmek, kayıt tutmak: kanuni yükümlülük
- Mağazanın güvenliği ve geliştirilmesi: meşru menfaat
- Kampanya e-postası göndermek: açık rızanız. Her e-postadaki bağlantıyla vazgeçebilirsiniz.

## Kimlerle paylaşıyoruz
Yalnız işin gerektirdiği kadarını: ödeme kuruluşu, kargo firması, e-posta ve barındırma hizmeti sağlayıcıları, muhasebeci ve yetkili kamu kurumları. Hizmet sağlayıcı yurt dışındaysa aktarımı KVKK'nın 9. maddesine uygun yaparız.

## Ne kadar saklıyoruz
Sipariş ve fatura kayıtlarını kanunun istediği süre boyunca, diğer verileri işleme amacı sürdükçe saklarız. Süre dolunca verileri siler ya da anonim hale getiririz.

## Haklarınız
KVKK'nın 11. maddesine göre verilerinizin işlenip işlenmediğini öğrenebilir, bilgi isteyebilir, düzeltilmesini veya silinmesini talep edebilir, işlemeye itiraz edebilir ve zararınızın giderilmesini isteyebilirsiniz. Başvurunuzu {{email}} adresine gönderin; en geç 30 gün içinde yanıtlarız.
`,
  },
  returns: {
    title: "İade ve iptal politikası",
    bodyMd: `## İade süresi
Ürünü teslim aldığınız günden itibaren {{days}} gün içinde gerekçe göstermeden iade edebilirsiniz.

## Nasıl iade edilir
1. İade isteğinizi bildirin: {{return_steps}} yeterlidir.
2. Ürünü, zarar görmeyecek şekilde paketleyin; faturayı da ekleyin.
3. İsteğiniz onaylanınca şu adrese gönderin: {{address}}

{{return_fees}}

## Ürünün durumu
Ürünü denemeniz iade hakkınızı etkilemez. Olağan incelemenin ötesinde kullanılmış veya zarar görmüş ürünlerde değer kaybı istenebilir.

## İade edilemeyen ürünler
Kişiye özel hazırlanan, çabuk bozulan ve ambalajı açıldığında hijyen nedeniyle iadesi uygun olmayan ürünler iade alınmaz.

## Geri ödeme
Tutarı, iade bildiriminizden sonra 14 gün içinde ödeme yaptığınız yöntemle geri öderiz. Bankanızın hesabınıza yansıtması birkaç gün sürebilir.

## Sipariş iptali
Kargoya verilmemiş siparişi {{email}} adresine yazarak iptal ettirebilirsiniz.

## Hasarlı veya yanlış ürün
Bize hemen yazın; masrafı bize ait olmak üzere değiştirir ya da bedelini iade ederiz.
`,
  },
  terms: {
    title: "Hizmet şartları",
    bodyMd: `Bu siteyi kullanarak aşağıdaki şartları kabul etmiş olursunuz. Site {{seller}} tarafından işletilir.

## Hesap
Hesap açarken doğru bilgi vermeniz ve şifrenizi korumanız gerekir. Hesabınızla yapılan işlemlerden siz sorumlusunuz; izinsiz kullanım görürseniz bize yazın.

## Sipariş ve fiyat
Fiyatlar vergiler dahildir ve sipariş anında gösterilen fiyat geçerlidir. Açık bir fiyat hatası varsa ya da ürün stokta kalmadıysa size haber verir, ödediğiniz tutarı iade ederiz.

## Kullanım kuralları
Siteyi hukuka aykırı amaçlarla, başkalarının haklarını ihlal edecek veya sitenin çalışmasını bozacak biçimde kullanamazsınız.

## Fikri haklar
Sitedeki metin, görsel ve logolar {{seller}} şirketine ya da izin veren hak sahiplerine aittir; izinsiz kullanılamaz.

## Sorumluluk
Siteyi kesintisiz sunmak için çalışırız, ancak bizden kaynaklanmayan kesintilerden sorumlu değiliz. Bu madde tüketici olarak kanundan doğan haklarınızı sınırlamaz.

## Değişiklikler ve uygulanacak hukuk
Şartları güncelleyebiliriz; siparişinize, sipariş verdiğiniz gün yayında olan metin uygulanır. Türk hukuku geçerlidir; tüketici hakem heyetleri ve tüketici mahkemeleri yetkilidir.

## İletişim
{{email}}
`,
  },
  shipping: {
    title: "Kargo ve teslimat",
    bodyMd: `## Hazırlık ve teslim süresi
Siparişinizi hazırlayıp kargoya veririz. Teslim süresi en fazla 30 gündür.

**Gönderdiğimiz ülkeler:** {{shipping_countries}}

## Kargo ücreti
Ücret ödeme sayfasında gösterilir.

## Takip
Sipariş kargoya verildiğinde takip numarası e-postayla gönderilir.

## Hasarlı paket
Paket hasarlıysa teslim almadan kargo görevlisine tutanak tutturun ve {{email}} adresine yazın.
`,
  },
  contact: {
    title: "İletişim bilgileri",
    bodyMd: `**{{seller}}**

**Adres:** {{address}}
**E-posta:** {{email}}
**Telefon:** {{phone}}
**Vergi / MERSİS no:** {{tax_id}}
`,
  },
  "legal-notice": {
    title: "Künye",
    bodyMd: `**Unvan:** {{seller}}
**Adres:** {{address}}
**E-posta:** {{email}}
**Telefon:** {{phone}}
**Vergi / MERSİS no:** {{tax_id}}
**KEP adresi:** [adres]
**Üye olunan meslek odası:** [oda adı]
`,
  },
}
