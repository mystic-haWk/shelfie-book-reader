# Pages: Android ebook reader

Stack: React + TypeScript + Vite + Tailwind + Zustand. Will be wrapped with Capacitor for Android.

Rules:
- Reader engine must stay behind the <BookRenderer> interface. UI code never imports foliate-js or pdf.js directly.
- All reading options live in the single ReaderSettings object.
- Mobile-first, touch targets at least 44px, respect safe areas.
- Run `npm run build` and fix all type errors before saying a task is done.
- Make small, focused changes. Don't refactor unrelated files.
- Never commit book files or .env files.