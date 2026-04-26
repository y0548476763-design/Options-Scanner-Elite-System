import requests

token = "8442918441:AAEZjhExbEzsP7nJtYIg_hL9eHebg08F59M"
chat_id = "7910834714"

url = f"https://api.telegram.org/bot{token}/sendMessage"
res = requests.post(url, json={
    "chat_id": chat_id,
    "text": "🎯🟢 *מערכת אופטימיזציית PMCC מחוברת בהצלחה!*\n\nהבוט מוכן ליירט ולשלוח התראות גלגול מהדשבורד ברגע שיופיעו הזדמנויות אלגוריתמיות.",
    "parse_mode": "Markdown"
})

print("Status:", res.status_code)
print("Response:", res.text)
