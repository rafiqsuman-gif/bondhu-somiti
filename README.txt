বন্ধু সঞ্চয় সমিতি - Progressive Web App (PWA) v1.3
====================================================

ঠিকানা: জোরারগঞ্জ, মিরসরাই, চট্টগ্রাম
পরিচালনা: জোরারগঞ্জ আদর্শ স্কুল ২০০২ ব্যাচ

----------------------------------------------
ফিচার
----------------------------------------------

✓ সদস্য প্রোফাইল (ID, পিতা/স্বামী, ঠিকানা, মাসিক সঞ্চয়, ছবি, Active/Inactive)
✓ সদস্য Statement ও PDF
✓ সদস্য যোগ / সম্পাদনা / মুছা / Deactivate
✓ সদস্য সঞ্চয় জমা ও উত্তোলন
✓ ব্যাংক হিসাব ব্যবস্থাপনা
✓ FDR ব্যবস্থাপনা (নতুন)
  - FDR Number, Bank, Branch, Account Number
  - Opening Date, Principal, Interest Rate, Tenure
  - Maturity Date (অটো ক্যালকুলেট)
  - Add / Edit / View FDR
  - Maturity Alert (৩০ দিনের মধ্যে)
  - Renew FDR (হিস্ট্রিসহ)
  - FDR History
  - FDR Statement
  - PDF Report (প্রিন্ট / Save as PDF)
✓ ড্যাশবোর্ড (সঞ্চয়, সদস্য, ব্যাংক, FDR অ্যালার্ট)
✓ মাসিক রিপোর্ট
✓ JSON ও CSV এক্সপোর্ট
✓ Google Drive Backup / Restore (সংরক্ষণ করলে Drive-এর ফাইল অটো আপডেট)
✓ ডার্ক মোড, অফলাইন PWA

নোট: ঋণদান কর্মসূচি নেই।

----------------------------------------------
ডেপ্লয়
----------------------------------------------
Netlify / Cloudflare Pages — bondhu-sanchoy ফোল্ডার আপলোড করুন।

----------------------------------------------
Google Drive Backup সেটআপ (একবার)
----------------------------------------------
1. console.cloud.google.com → নতুন প্রজেক্ট।
2. APIs & Services → Library → "Google Drive API" Enable।
3. OAuth consent screen → External → অ্যাপের নাম/ইমেইল দিন → Publish app (In production)।
   (scope: drive.file — non-sensitive, আলাদা Google ভেরিফিকেশন লাগে না)
4. Credentials → Create credentials → OAuth client ID → Web application।
   Authorized JavaScript origins-এ অ্যাপের ডোমেইন দিন, যেমন:
   https://username.github.io  (শেষে / বা পাথ নয়)
5. Client ID কপি করে অ্যাপের Backup পেজ → "প্রথমবার সেটআপ"-এ বসান।
   অথবা app.js-এর GDRIVE_CLIENT_ID_DEFAULT-এ বসিয়ে দিন (তখন সব ডিভাইসে নিজে থেকেই কাজ করবে)।
6. "Google Drive সংযুক্ত করুন" চাপুন → অনুমতি দিন।

নিয়ম:
- অটো আপডেট চালু থাকলে প্রতিটি সংরক্ষণের ~৪ সেকেন্ড পর Drive-এর bondhu-sanchoy-backup.json আপডেট হয়।
- Google-এর নিয়মে অনুমতি-টোকেন ১ ঘণ্টা বৈধ। মেয়াদ শেষে backup "বাকি" থাকে এবং অ্যাপে পরের ট্যাপে নিজে নবায়ন হয়ে আপলোড হয়।
- অন্য ডিভাইস থেকে Drive ফাইল বদলে গেলে অটো আপডেট ওভাররাইট করে না — সতর্ক করে (ডেটা হারানো ঠেকাতে)।
- ডেটা খালি থাকলে অটো আপডেট Drive-এর backup মুছে খালি ফাইল বসায় না।

সংস্করণ: 1.4.0
