import unittest

from build_catalog import ShopCrawler, availability_from_text, availability_label, clean_brand, dedupe_offers, extract_product, is_off_topic, is_product_url, parse_price, shop_origin


class CatalogTests(unittest.TestCase):
    def test_product_url_filter(self):
        self.assertTrue(is_product_url("https://shop.example/crema-viso/123456-crema-idratante.html"))
        self.assertTrue(is_product_url("https://shop.example/product/siero-vitamina-c"))
        self.assertFalse(is_product_url("https://shop.example/blog/crema-viso"))
        self.assertFalse(is_product_url("https://shop.example/cart"))
        self.assertFalse(is_product_url("https://shop.example/integratori/123456-vitamina-d.html"))
        self.assertTrue(is_product_url(
            "https://www.promofarma.com/it/bioderma-hydrabio-h2o-acqua-micellare-250ml/p-10376",
            "https://www.promofarma.com/it/sitemaps/cp-sitemap_product-cosmetici_e_bellezza-viso.xml",
        ))
        self.assertFalse(is_product_url("https://www.promofarma.com/it/bioderma-hydrabio-h2o-acqua-micellare-250ml/p-10376"))

    def test_jsonld_product(self):
        page = '''<script type="application/ld+json">
        {"@context":"https://schema.org","@type":"Product","name":"Brand Siero Viso 30 ml",
         "brand":{"@type":"Brand","name":"Brand"},"image":"https://img.example/siero.jpg",
         "gtin13":"1234567890123","sku":"ABC1",
         "offers":{"@type":"Offer","price":"19.90","priceCurrency":"EUR",
         "availability":"https://schema.org/InStock","url":"https://shop.example/siero"}}
        </script>'''
        product = extract_product(page, "https://shop.example/siero", "Negozio")
        self.assertEqual(product["marca"], "Brand")
        self.assertEqual(product["prezzo"], 19.9)
        self.assertEqual(product["disponibilita"], "Disponibile")
        self.assertEqual(product["ean"], "1234567890123")

    def test_opengraph_fallback(self):
        page = '''<meta property="og:title" content="Crema mani 50 ml">
        <meta property="og:image" content="https://img.example/mani.jpg">
        <meta property="product:price:amount" content="7,50">
        <meta property="product:availability" content="out of stock">'''
        product = extract_product(page, "https://shop.example/mani", "Negozio")
        self.assertEqual(product["prezzo"], 7.5)
        self.assertEqual(product["disponibilita"], "Esaurito")

    def test_prices_and_availability(self):
        self.assertEqual(parse_price("€ 1.299,00"), 1299.0)
        self.assertEqual(parse_price("12.99"), 12.99)
        self.assertEqual(availability_label("https://schema.org/LimitedAvailability"), "Disponibilità limitata")
        self.assertEqual(availability_from_text("<p>Ampia disponibilità</p>"), "Disponibile")
        self.assertEqual(availability_from_text("<p>Solo 6 unità a questo prezzo</p>"), "Disponibilità limitata")


    def test_shop_origin_from_domain(self):
        # Regression: shops added with only "domain" crashed the whole run
        # with KeyError 'origin' after ~22 minutes, saving nothing.
        self.assertEqual(shop_origin({"name": "X", "domain": "example.it"}), "https://www.example.it")
        self.assertEqual(shop_origin({"name": "X", "origin": "https://www.example.it/"}), "https://www.example.it")
        crawler = ShopCrawler({"name": "X", "domain": "example.it"}, 1.1)
        self.assertEqual(crawler.origin, "https://www.example.it")

    def test_clean_brand(self):
        self.assertEqual(clean_brand("Goovi C", "Goovi Siero Vitamina C 30 ml"), "Goovi")
        self.assertEqual(clean_brand("L'ERBOLARIO SB Srl", "Crema viso 50 ml"), "L'Erbolario")
        self.assertEqual(clean_brand("Farmacisti Per La Ricerca", "Bioderma Crema Viso 40 ml"), "Bioderma")
        self.assertEqual(clean_brand("Farmacisti Per La Ricerca", "Crema viso 40 ml"), "")
        self.assertEqual(clean_brand("La Roche Posay", "Cicaplast 40 ml"), "La Roche-Posay")
        self.assertEqual(clean_brand("Isdin", "Fotoprotector 50 ml"), "ISDIN")
        self.assertEqual(clean_brand("Brand Ignoto S.r.l.", "Crema 50 ml"), "Brand Ignoto")

    def test_off_topic_products_are_rejected(self):
        self.assertTrue(is_off_topic("Pulmoll Arancia senza zucchero + vitamina C 45 grammi", "Pulmoll"))
        self.assertTrue(is_off_topic("Caramelle alla vitamina C", "Qualcuno"))
        self.assertTrue(is_off_topic("Integratore vitamina C 60 compresse", "Qualcuno"))
        self.assertFalse(is_off_topic("Siero vitamina C 30 ml", "Goovi"))
        page = """<script type="application/ld+json">
        {"@type":"Product","name":"Pulmoll Arancia senza zucchero + vitamina C 45 grammi",
         "brand":{"@type":"Brand","name":"Pulmoll"},
         "offers":{"@type":"Offer","price":"2.37","priceCurrency":"EUR"}}
        </script>"""
        self.assertIsNone(extract_product(page, "https://shop.example/pulmoll", "Negozio"))

    def test_dedupe_keeps_most_recent_offer_per_shop(self):
        offers = [
            {"titolo": "Siero Vitamina C 30 ml", "marca": "Goovi", "sito": "Negozio",
             "prezzo": 19.90, "ean": "1234567890123", "updatedAt": "2026-12-20T10:00:00Z"},
            {"titolo": "Siero Vitamina C 30 ml", "marca": "Goovi", "sito": "Negozio",
             "prezzo": 17.90, "ean": "1234567890123", "updatedAt": "2026-12-29T10:00:00Z"},
            {"titolo": "Siero Vitamina C 30 ml", "marca": "Goovi", "sito": "Altro",
             "prezzo": 21.90, "ean": "1234567890123", "updatedAt": "2026-12-20T10:00:00Z"},
        ]
        deduped = dedupe_offers(offers)
        self.assertEqual(len(deduped), 2)
        same_shop = [o for o in deduped if o["sito"] == "Negozio"][0]
        self.assertEqual(same_shop["prezzo"], 17.90)

    def test_shipping_from_jsonld(self):
        page = """<script type="application/ld+json">
        {"@type":"Product","name":"Brand Siero Viso 30 ml",
         "brand":{"@type":"Brand","name":"Brand"},
         "offers":{"@type":"Offer","price":"19.90","priceCurrency":"EUR",
         "shippingDetails":{"@type":"OfferShippingDetails",
           "shippingRate":{"@type":"MonetaryAmount","value":"4.90","currency":"EUR"}}}}
        </script>"""
        product = extract_product(page, "https://shop.example/siero", "Negozio")
        self.assertEqual(product["spedizione"], 4.90)


if __name__ == "__main__":
    unittest.main()
