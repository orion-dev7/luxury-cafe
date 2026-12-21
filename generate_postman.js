const fs = require('fs');

const collection = {
	"info": {
		"name": "Digital Menu API (Full)",
		"schema": "https://schema.getpostman.com/json/collection/v2.1.0/collection.json"
	},
	"item": [
		{
			"name": "Auth",
			"item": [
				{ "name": "Login", "request": { "method": "POST", "url": "{{baseUrl}}/api/auth/login", "body": { "mode": "raw", "raw": "{\"email\":\"admin@restaurant.com\",\"password\":\"password\"}", "options": { "raw": { "language": "json" } } } } },
				{ "name": "Get Me", "request": { "method": "GET", "url": "{{baseUrl}}/api/auth/me", "header": [{ "key": "Authorization", "value": "Bearer {{token}}" }] } },
				{ "name": "Logout", "request": { "method": "POST", "url": "{{baseUrl}}/api/auth/logout", "header": [{ "key": "Authorization", "value": "Bearer {{token}}" }] } },
				{ "name": "Change Password", "request": { "method": "PATCH", "url": "{{baseUrl}}/api/auth/password", "header": [{ "key": "Authorization", "value": "Bearer {{token}}" }], "body": { "mode": "raw", "raw": "{\"currentPassword\":\"password\",\"newPassword\":\"newpassword\"}", "options": { "raw": { "language": "json" } } } } }
			]
		},
		{
			"name": "Admin Categories",
			"item": [
				{ "name": "Get Admin Categories", "request": { "method": "GET", "url": "{{baseUrl}}/api/admin/categories", "header": [{ "key": "Authorization", "value": "Bearer {{token}}" }] } },
				{ "name": "Create Category", "request": { "method": "POST", "url": "{{baseUrl}}/api/admin/categories", "header": [{ "key": "Authorization", "value": "Bearer {{token}}" }], "body": { "mode": "raw", "raw": "{\"name\":\"Burgers\",\"description\":\"Delicious burgers\"}", "options": { "raw": { "language": "json" } } } } },
				{ "name": "Reorder Categories", "request": { "method": "PATCH", "url": "{{baseUrl}}/api/admin/categories/reorder", "header": [{ "key": "Authorization", "value": "Bearer {{token}}" }], "body": { "mode": "raw", "raw": "{\"categories\":[{\"id\":\"CAT_ID\",\"order\":1}]}", "options": { "raw": { "language": "json" } } } } },
				{ "name": "Get Category by ID", "request": { "method": "GET", "url": "{{baseUrl}}/api/admin/categories/:categoryId", "header": [{ "key": "Authorization", "value": "Bearer {{token}}" }] } },
				{ "name": "Update Category", "request": { "method": "PATCH", "url": "{{baseUrl}}/api/admin/categories/:categoryId", "header": [{ "key": "Authorization", "value": "Bearer {{token}}" }], "body": { "mode": "raw", "raw": "{\"name\":\"Updated Burgers\"}", "options": { "raw": { "language": "json" } } } } },
				{ "name": "Delete Category", "request": { "method": "DELETE", "url": "{{baseUrl}}/api/admin/categories/:categoryId", "header": [{ "key": "Authorization", "value": "Bearer {{token}}" }] } }
			]
		},
		{
			"name": "Admin Foods",
			"item": [
				{ "name": "Get Admin Foods", "request": { "method": "GET", "url": "{{baseUrl}}/api/admin/foods", "header": [{ "key": "Authorization", "value": "Bearer {{token}}" }] } },
				{ "name": "Create Food", "request": { "method": "POST", "url": "{{baseUrl}}/api/admin/foods", "header": [{ "key": "Authorization", "value": "Bearer {{token}}" }], "body": { "mode": "raw", "raw": "{\"name\":\"Cheeseburger\",\"description\":\"tasty\",\"price\":10.99,\"category\":\"CAT_ID\"}", "options": { "raw": { "language": "json" } } } } },
				{ "name": "Get Food by ID", "request": { "method": "GET", "url": "{{baseUrl}}/api/admin/foods/:foodId", "header": [{ "key": "Authorization", "value": "Bearer {{token}}" }] } },
				{ "name": "Update Food", "request": { "method": "PATCH", "url": "{{baseUrl}}/api/admin/foods/:foodId", "header": [{ "key": "Authorization", "value": "Bearer {{token}}" }], "body": { "mode": "raw", "raw": "{\"price\":12.99}", "options": { "raw": { "language": "json" } } } } },
				{ "name": "Delete Food", "request": { "method": "DELETE", "url": "{{baseUrl}}/api/admin/foods/:foodId", "header": [{ "key": "Authorization", "value": "Bearer {{token}}" }] } },
				{ "name": "Change Availability", "request": { "method": "PATCH", "url": "{{baseUrl}}/api/admin/foods/:foodId/availability", "header": [{ "key": "Authorization", "value": "Bearer {{token}}" }], "body": { "mode": "raw", "raw": "{\"isAvailable\":false}", "options": { "raw": { "language": "json" } } } } },
				{ "name": "Upload Food Image", "request": { "method": "POST", "url": "{{baseUrl}}/api/admin/foods/:foodId/image", "header": [{ "key": "Authorization", "value": "Bearer {{token}}" }], "body": { "mode": "formdata", "formdata": [{"key":"image","type":"file","src":[]}] } } },
				{ "name": "Delete Food Image", "request": { "method": "DELETE", "url": "{{baseUrl}}/api/admin/foods/:foodId/image", "header": [{ "key": "Authorization", "value": "Bearer {{token}}" }] } }
			]
		},
		{
			"name": "Admin Promotions",
			"item": [
				{ "name": "Get Admin Promotions", "request": { "method": "GET", "url": "{{baseUrl}}/api/admin/promotions", "header": [{ "key": "Authorization", "value": "Bearer {{token}}" }] } },
				{ "name": "Create Promotion", "request": { "method": "POST", "url": "{{baseUrl}}/api/admin/promotions", "header": [{ "key": "Authorization", "value": "Bearer {{token}}" }], "body": { "mode": "raw", "raw": "{\"title\":\"Promo\",\"description\":\"Desc\",\"discountPercentage\":10,\"startDate\":\"2026-08-01\",\"endDate\":\"2026-08-30\",\"isActive\":true}", "options": { "raw": { "language": "json" } } } } },
				{ "name": "Get Promotion by ID", "request": { "method": "GET", "url": "{{baseUrl}}/api/admin/promotions/:promoId", "header": [{ "key": "Authorization", "value": "Bearer {{token}}" }] } },
				{ "name": "Update Promotion", "request": { "method": "PATCH", "url": "{{baseUrl}}/api/admin/promotions/:promoId", "header": [{ "key": "Authorization", "value": "Bearer {{token}}" }], "body": { "mode": "raw", "raw": "{\"discountPercentage\":15}", "options": { "raw": { "language": "json" } } } } },
				{ "name": "Delete Promotion", "request": { "method": "DELETE", "url": "{{baseUrl}}/api/admin/promotions/:promoId", "header": [{ "key": "Authorization", "value": "Bearer {{token}}" }] } }
			]
		},
		{
			"name": "Admin Settings",
			"item": [
				{ "name": "Get Settings", "request": { "method": "GET", "url": "{{baseUrl}}/api/admin/settings", "header": [{ "key": "Authorization", "value": "Bearer {{token}}" }] } },
				{ "name": "Update Settings", "request": { "method": "PATCH", "url": "{{baseUrl}}/api/admin/settings", "header": [{ "key": "Authorization", "value": "Bearer {{token}}" }], "body": { "mode": "raw", "raw": "{\"restaurantName\":\"My Restaurant\"}", "options": { "raw": { "language": "json" } } } } },
				{ "name": "Upload Logo", "request": { "method": "POST", "url": "{{baseUrl}}/api/admin/settings/logo", "header": [{ "key": "Authorization", "value": "Bearer {{token}}" }], "body": { "mode": "formdata", "formdata": [{"key":"logo","type":"file","src":[]}] } } },
				{ "name": "Delete Logo", "request": { "method": "DELETE", "url": "{{baseUrl}}/api/admin/settings/logo", "header": [{ "key": "Authorization", "value": "Bearer {{token}}" }] } }
			]
		},
		{
			"name": "Admin QRCode",
			"item": [
				{ "name": "Get QRCodes", "request": { "method": "GET", "url": "{{baseUrl}}/api/admin/qrcode", "header": [{ "key": "Authorization", "value": "Bearer {{token}}" }] } },
				{ "name": "Generate QRCode", "request": { "method": "POST", "url": "{{baseUrl}}/api/admin/qrcode", "header": [{ "key": "Authorization", "value": "Bearer {{token}}" }], "body": { "mode": "raw", "raw": "{\"tableNumber\":\"5\"}", "options": { "raw": { "language": "json" } } } } },
				{ "name": "Delete QRCode", "request": { "method": "DELETE", "url": "{{baseUrl}}/api/admin/qrcode/:id", "header": [{ "key": "Authorization", "value": "Bearer {{token}}" }] } }
			]
		},
		{
			"name": "Admin Analytics",
			"item": [
				{ "name": "Get Analytics", "request": { "method": "GET", "url": "{{baseUrl}}/api/admin/analytics", "header": [{ "key": "Authorization", "value": "Bearer {{token}}" }] } }
			]
		},
		{
			"name": "Public Menu",
			"item": [
				{ "name": "Get Complete Menu", "request": { "method": "GET", "url": "{{baseUrl}}/api/menu" } },
				{ "name": "Get Categories", "request": { "method": "GET", "url": "{{baseUrl}}/api/menu/categories" } },
				{ "name": "Get Foods", "request": { "method": "GET", "url": "{{baseUrl}}/api/menu/foods" } },
				{ "name": "Get Food Detail", "request": { "method": "GET", "url": "{{baseUrl}}/api/menu/foods/:foodId" } },
				{ "name": "Get Promotions", "request": { "method": "GET", "url": "{{baseUrl}}/api/menu/promotions" } },
				{ "name": "Get Restaurant Info", "request": { "method": "GET", "url": "{{baseUrl}}/api/menu/restaurant" } }
			]
		},
		{
			"name": "Public Analytics",
			"item": [
				{ "name": "Track Event", "request": { "method": "POST", "url": "{{baseUrl}}/api/analytics/event", "body": { "mode": "raw", "raw": "{\"eventType\":\"menu_view\",\"metadata\":{\"tableNumber\":\"5\"}}", "options": { "raw": { "language": "json" } } } } }
			]
		}
	],
	"variable": [
		{ "key": "baseUrl", "value": "http://localhost:5000", "type": "string" },
		{ "key": "token", "value": "", "type": "string" }
	]
};

fs.writeFileSync('./Digital_Menu_Postman_Collection.json', JSON.stringify(collection, null, 2));
console.log('Postman collection written successfully.');
