# «Цель миллион» · final-v24

[Посмотреть на .com](https://million.gazfond-pn.com/final-v24/) · [Сравнить взносы](https://million.gazfond-pn.com/final-v24/#comparison) · [Методика расчёта](https://million.gazfond-pn.com/final-v24/metodika/)

Тестовая страница `index.html` содержит сравнение, ссылку на методику и встроенный знак в шапке. При подготовке комплекта первого выпуска для .ru эти изменения автоматически исключаются.

Первая сборка для согласования из ревизии `a608dc0`. [Архив для ИТ](release/final-v24-server.zip), [контрольная сумма](release/SHA256SUMS), [порядок размещения](release/00-README.txt). Рабочий адрес https://million.gazfond-pn.ru/. Для размещения годится только содержимое `release/public/`. На боевой сайт изменения не отправлялись.

- [Исходная сверка](reports/baseline/README.md) и [приёмка](reports/acceptance/README.md).
- [Наблюдения после внедрения](reports/monitoring.md), [проверки финансовой модели и выгрузок](_checks/README.md).
- Файлы `counter/` и `modules/` унаследованы из v23, в поставку ИТ не входят. Адреса и кампания `pds_million_v23` сохранены.

## Воспроизвести выпуск

Из `final-v24/`. Понадобятся Python 3.10+, Chromium в PATH, Playwright для Python, для полной регрессии также Node.js, Pillow, PyMuPDF, zxing-cpp, icalendar и curl. Размещайте зависимости в отдельной среде. Не запускайте сборщики предыдущих версий.

```sh
python3 -B _checks/build.py --month 2026-12
python3 -B _checks/build.py --month 2026-12 --check
python3 -B _checks/test_static.py --month 2026-12
python3 -B _checks/release.py --month 2026-12
python3 -B _checks/acceptance.py 2026-12
python3 -B prototype/preview.py
python3 -B prototype/test_preview.py
python3 -B prototype/test_scope.py
python3 -B _checks/audit.py local
node _checks/test_million.js
node _checks/test_timeline.js
python3 -B _checks/test_exports.py
python3 -B _checks/test_scenarios.py
python3 -B _checks/test_goals.py
python3 -B _checks/test_mobile.py
python3 -B _checks/test_plan_links.py
```

Для новой сборки опустите `--month 2026-12` и аргумент месяца у acceptance.py. По умолчанию используется текущий месяц Москвы. Пересобирайте и проверяйте пример при смене месяца и перед выпуском. `build.py` обновляет SRI, CSP и статический HTML. В чистом браузере на loopback без аналитики он читает вывод действующей страницы за указанный месяц. Параметры из адреса в генератор не передаются. `release.py` заново проверяет дату, формирует комплект, распаковывает его в чистый каталог и проверяет каждый файл. `--check` проверяет существующую сборку. На сервере скрипты не нужны.

## Аудит

- `python3 -B _checks/browser.py baseline` и `python3 -B _checks/browser.py` сохраняют локальные прогоны до и после в `.work/before` и `.work/after`. Для сравнимости используется 15 декабря 2026 года. Сохранённые в reports измерения не затираются.
- `python3 -B _checks/audit.py baseline` проверяет исходные ZIP одной ревизии через Git, сравнивает с v23 и рабочим сайтом. Требуется история с исходным коммитом. `python3 -B _checks/audit.py production` сверяет рабочие ответы с новым манифестом **после размещения**. Обе команды выполняют только GET без выполнения кода страницы, записывают CSV в `.work/` и завершаются ненулевым кодом при неполном совпадении ожидаемых ответов. Заголовки X-Robots-Tag и meta robots, статусы служебных путей, редиректы и MIME проверяйте также вручную.
- Локальные тесты используют loopback либо перехватывают весь трафик Playwright, включая код Метрики. Номера счётчиков, адреса с параметрами и объекты личных планов нельзя переносить в логи наблюдений.

## Отдельно от первого выпуска

[Прототип второго выпуска на .com](prototype/README.md) содержит сравнение пяти взносов и методику. [Вопросы для согласования](prototype/methodology-register.md) и [задание редакции](prototype/editorial.md) находятся вне серверного комплекта. В [исследовании спроса](reports/demand/README.md) десять гипотез без подтверждённых данных из кабинетов. Новые поисковые страницы и файлы эксперимента для ИИ в выпуск не добавлены.
