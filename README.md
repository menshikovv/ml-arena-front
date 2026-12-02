# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Babel](https://babeljs.io/) (or [oxc](https://oxc.rs) when used in [rolldown-vite](https://vite.dev/guide/rolldown)) for Fast Refresh
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/) for Fast Refresh

## React Compiler

The React Compiler is currently not compatible with SWC. See [this issue](https://github.com/vitejs/vite-plugin-react/issues/428) for tracking the progress.

## Яндекс Метрика и Вебмастер

Используйте Яндекс ID команды (или выдайте доступ к сервисам ответственным участникам команды). Не передавайте пароль, OAuth-токен или ключ API: для этой интеграции они не нужны.

1. В [Яндекс Метрике](https://metrika.yandex.ru/) добавьте счётчик «ML-Арена» для `mlarena.ru`. Включите приём данных только с указанного адреса, без поддоменов. Для одних просмотров оставьте Вебвизор выключенным. Для записи сессий отключите ограниченный режим, включите Вебвизор в настройках счётчика и на вкладке «Вебвизор» оставьте «Записывать все поля» выключенным. Карты кликов, автоматические цели, дополнительные настройки отслеживания и Яндекс Тег Менеджер не включайте. Карта скроллинга и аналитика форм не используются в SPA. Скопируйте числовой номер счётчика.
2. В [Яндекс Вебмастере](https://webmaster.yandex.ru/) добавьте `https://mlarena.ru/`. На экране подтверждения прав выберите метатег и скопируйте только значение `content`, не весь HTML. Вместо метатега можно подтвердить права TXT-записью DNS; для этого варианта переменная подтверждения не нужна.
3. Поместите номер в `VITE_YANDEX_METRIKA_ID`, код метатега в `VITE_YANDEX_WEBMASTER_VERIFICATION` в `.env.production.local` (пример в `.env.production.example`) **в среде, где собирается релиз**, либо передайте их как переменные окружения сборки. Для Вебвизора дополнительно задайте `VITE_YANDEX_WEBVISOR=true`. Выполните `npm run build` и выложите весь `dist/`, включая `robots.txt` и `sitemap.xml`. Сохраните действующий `VITE_API_URL`. Перезапуск без пересборки не подставит значения.
4. В Вебмастере нажмите «Подтвердить», затем в настройках Sitemap добавьте `https://mlarena.ru/sitemap.xml`. Проверьте, что оба файла возвращают 200 и содержат свои данные, а не SPA HTML. Можно отправить главную на переобход.
5. Для проверки Метрики откройте главную по HTTPS и согласитесь на аналитику. Проверьте загрузку `mc.yandex.ru/metrika/tag.js` и появление просмотров главной, входа и внутренних страниц тестового аккаунта. Повторите в инкогнито с «Только необходимые»: запроса скрипта не должно быть. Для Вебвизора при первом согласии отметьте соответствующую галочку, пройдите несколько разрешённых страниц и проверьте реальную запись: видны только разрешённые блоки, поля замаскированы, вход, профили и админка не записываются.

Раздел о cookie, аналитике и отзыве согласия доступен в политике обработки данных и в настройках cookie до входа. Перед включением счётчика на рабочем сайте владелец подтверждает актуальность этого раздела и полной политики обработки данных. Вебмастер можно подключать отдельно.

Для целей выберите в Метрике «Цели → Добавить цель → Целевое событие», затем условие точного совпадения. Идентификаторы:

| Цель | Идентификатор |
|---|---|
| Переход ко входу с главной, не факт входа | `landing_login_click` |
| Переход к соревнованиям | `landing_competitions_click` |
| Переход к дуэлям | `landing_duels_click` |
| Переход к рейтингу | `landing_rating_click` |
| Переход к ML-паспорту | `landing_passport_click` |
| Переход в блог | `landing_blog_click` |
| Открытие статьи из каталога, не факт прочтения | `blog_article_click` |

Просмотры учитываются на уровне маршрутов SPA: на главной, входе, страницах восстановления, в блоге, соревнованиях, дуэлях, рейтинге, ML-паспорте, админке и остальных внутренних разделах после входа. В просмотрах используются шаблоны, например `/profile/member` или `/competitions/detail/leaderboard`, без реальных ID и заголовков. Адреса с произвольными параметрами и фрагментами, включая токены, поиск и UTM-ссылки, исключены. Известные безопасные варианты, например `/login?return_to=%2Fblog`, учитываются без параметров.

Вебвизор требует отдельного согласия. Он активен только на главной и стартовых страницах блога, соревнований, дуэлей, рейтинга и тарифов. Содержимое страницы скрыто по умолчанию, открыты только проверенные статические блоки. Не добавляйте `ym-show-content` к вводу, персональным данным или содержимому от пользователей. Действия до согласия не отправляются задним числом. Согласие можно отозвать через «Настройки cookie» в подвале, меню аккаунта или на страницах входа и восстановления.

При закрытом тестировании sitemap содержит только главную. Когда разделы откроются для гостей, нужно вместе пересмотреть маршруты, robots.txt и список URL в Sitemap. robots.txt не заменяет авторизацию.

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.
