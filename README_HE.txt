CLASH ISLAND — ONLINE (קבצים להעלאה ל-GitHub)

המאגר מחובר ל-Render: כל שינוי ב-main עולה לאוויר.

ב-Render יש להגדיר:
- Runtime: Node
- Branch: main
- Root Directory: להשאיר ריק
- Build Command: npm install
- Start Command: npm start
- Health Check Path: /health

הקובץ server.js מגיש את index.html משורש המאגר, כך שלא צריך תיקיית public.

הערה: לאחר העלאת הקבצים יש לבצע Deploy latest commit ב-Render. זו תשתית ראשונית למשחק עם חברים, ועדיין יש לבדוק חיבור אמיתי בין שני מחשבים.

שליטה במשחק:
- ב-Render: Environment > Add Environment Variable > שם ADMIN_PASSWORD, ערך: סיסמה של 10 תווים לפחות.
- לא לכתוב את הסיסמה בקבצים כאן: המאגר ציבורי.
- אתר השליטה עצמו פרטי ולא נמצא במאגר הזה.

מקוריות ופרטיות:
- לפני שמוסיפים מודל, תמונה, צליל או גופן: לרשום ב-CREDITS.md מאיפה הוא ומה הרישיון.
- privacy.html מסביר לשחקנים מה נשמר. אם מתחילים לשמור משהו חדש, מעדכנים אותו.
- שחקן יכול למחוק את החשבון שלו בעצמו: SETTINGS > Delete my account.
