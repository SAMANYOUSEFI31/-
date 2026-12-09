# ۱۵. استفاده

## چه چیزی بارگذاری شود
| لایه | فایل | توضیح |
|---|---|---|
| توکن‌ها | `tokens.css` (ساخته‌شده از `tokens.json`) | متغیرهای CSS روی `:root`، کلاس هر سبک تایپ (`body-md`، …) و `@font-face` |
| قلم | `fonts/vazirmatn-arabic-*.woff2` و `vazirmatn-latin-*.woff2` | هر شش فایل؛ با `font-display: swap` |
| کامپوننت‌ها | `components/bundle.css` و `components/bundle.js` | بعد از React 18 و ReactDOM 18؛ همه زیر `window.Bushido` |
| نشان | گروه Logos | SVG برای رابط، PNG برای آیکون اپ |

ریشهٔ سند: `<html lang="fa" dir="rtl">` و `<meta name="theme-color" content="#09090b">` (= `surface-page`). در PWA، `background_color` و `theme_color` مانیفست هم همین مقدار است.

## نمونهٔ کد
```jsx
const { Button, TextField, ToastProvider, useToast } = window.Bushido;

function Save() {
  const toast = useToast();
  return <Button onClick={() => toast.show({ intent: 'success', message: 'ذخیره شد.' })}>ذخیره</Button>;
}
// <ToastProvider><Save /></ToastProvider>
```

## خروجی برای ابزارها
- **Figma:** دو مجموعهٔ متغیر، `Primitives` (طیف‌ها و مقیاس‌ها) و `Semantic` (نقش‌ها، با ارجاع به Primitives)، و یک حالت `dark`. سبک‌های متن از گروه‌های Typography.
- **کد:** `tokens.json` به قالب W3C DTCG (نسخهٔ 2025.10) تبدیل‌پذیر است. با Style Dictionary از همان فایل خروجی CSS، Tailwind (theme)، Swift، Kotlin یا Dart برای Flutter ساخته می‌شود.
- **Tailwind:** رنگ‌ها، فاصله‌ها، گردی‌ها و screens از همین توکن‌ها، با همان نام‌ها (`bg-surface-raised`، `p-inset-md`، `rounded-control`).

## اپ و PWA
همان توکن‌ها، با این تفاوت‌ها: هدف لمس اصلی `touch-target-comfortable` (۴۸)، ناوبری با `BottomNav` و `safe-bottom`، و بازخورد لمسی بخش ۸.
