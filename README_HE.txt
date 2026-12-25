CLASH ISLAND — ONLINE (קבצים להעלאה ל-GitHub)

הקבצים בחבילה זו מוכנים להעלאה ישירות לתיקייה הראשית של המאגר. אין צורך ליצור תיקיית משנה ואין צורך לחלץ ZIP.

יש להעלות את כל חמשת הקבצים לתיקייה הראשית של GitHub:
- index.html
- server.js
- package.json
- render.yaml
- README_HE.txt

ב-GitHub: לפתוח את המאגר > Add file > Upload files > לגרור את חמשת הקבצים > Commit changes.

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
