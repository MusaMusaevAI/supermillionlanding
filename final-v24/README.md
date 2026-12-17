# «Цель миллион» · final-v24

Проверка выпуска на основе `7eb3c7a`. [Обзор изменений](review/REVIEW.html) · [Протокол смены дат](review/month-rollover.csv). [Архив для ИТ](release/final-v24-server.zip), [контрольная сумма](release/SHA256SUMS), [порядок размещения](release/00-README.txt). Рабочий адрес https://million.gazfond-pn.ru/. Для размещения годится только содержимое `release/public/`. Выпуск с этого компьютера не выполнялся.

- [Исходная сверка](reports/baseline/README.md) и [приёмка](reports/acceptance/README.md).
- [Наблюдения после внедрения](reports/monitoring.md), [проверки финансовой модели и выгрузок](_checks/README.md).
- Файлы `counter/` и `modules/` унаследованы из v23, в поставку ИТ не входят. Адреса и кампания `pds_million_v23` сохранены.

## Воспроизвести выпуск

Из `final-v24/`. Понадобятся Python 3.10+, Chromium в PATH, Playwright для Python, для полной регрессии также Node.js, Pillow, PyMuPDF, zxing-cpp, icalendar и curl. Размещайте зависимости в отдельной среде. Не запускайте сборщики предыдущих версий.

```sh
python3 -B _checks/build.py
python3 -B _checks/build.py --check
python3 -B _checks/test_static.py
python3 -B _checks/release.py
python3 -B _checks/release.py --check
python3 -B _checks/acceptance.py
python3 -B _checks/test_rollover.py
node _checks/test_parity.js
python3 -B _checks/test_buttons.py
python3 -B _checks/test_tracking.py
python3 -B _checks/test_delivery.py
python3 -B _checks/audit.py local
node _checks/test_million.js
node _checks/test_timeline.js
python3 -B _checks/test_exports.py
python3 -B _checks/test_scenarios.py
python3 -B _checks/test_goals.py
python3 -B _checks/test_mobile.py
python3 -B _checks/test_plan_links.py
```

Месяц демонстрационного примера задаёт `EXAMPLE_MONTH` в `_checks/browser.py`. Команда `build.py` обновляет SRI, CSP и HTML по результатам реального калькулятора в Chromium. Дата приёмки записывается отдельно. При смене месяца и года пересборка не требуется. При изменении методики, условий или утверждённого примера нужны отдельная проверка и новый выпуск.

`release.py --check` сверяет исходники и каждый файл комплекта. Эта проверка обязательна и входит в `acceptance.py`. `test_static.py` отдельно проверяет генератор на двух датах. `test_rollover.py` обслуживает одну распаковку неизменного ZIP по HTTP, меняя только часы тестового браузера. Все тесты запускайте с включёнными assert. Для сравнения кнопок нужна копия базы `7eb3c7a` в `.work/review-base/`, её подготовку описывает [отчёт](review/TEST-REPORT.md). На сервере скрипты проверки не нужны.

## Локальный просмотр

[Архив с обзором и лендингом](review/final-v24-preview.zip) предназначен для проверки. После распаковки откройте `review/REVIEW.html`. Для проверки PDF и интерактивного расчёта запустите HTTP-сервер по инструкции `00-START.txt` в архиве. Снимки и Lighthouse можно повторить через `_checks/measure_review.py`, команды есть в [протоколе](review/TEST-REPORT.md). После обновления отчётов `python3 -B _checks/pack_review.py` проверяет связь с SHA-256 поставки и собирает архив просмотра.

## Аудит

- `python3 -B _checks/browser.py baseline` и `python3 -B _checks/browser.py` сохраняют локальные прогоны до и после в `.work/before` и `.work/after`. Для сравнимости используется 15 декабря 2026 года. Сохранённые в reports измерения не затираются.
- `python3 -B _checks/audit.py baseline` проверяет исходные ZIP одной ревизии через Git, сравнивает с v23 и рабочим сайтом. Требуется история с исходным коммитом. `python3 -B _checks/audit.py production` сверяет рабочие ответы с новым манифестом **после размещения**. Обе команды выполняют только GET без выполнения кода страницы, записывают CSV в `.work/` и завершаются ненулевым кодом при неполном совпадении ожидаемых ответов. Заголовки X-Robots-Tag и meta robots, статусы служебных путей, редиректы и MIME проверяйте также вручную.
- Локальные тесты используют loopback либо перехватывают весь трафик Playwright, включая код Метрики. Номера счётчиков, адреса с параметрами и объекты личных планов нельзя переносить в логи наблюдений.

## Отдельно от первого выпуска

[Локальный прототип второго выпуска](prototype/README.md) содержит сравнение пяти взносов и методику. [Вопросы для согласования](prototype/methodology-register.md) и [задание редакции](prototype/editorial.md) остаются внутри рабочей ветки. В [исследовании спроса](reports/demand/README.md) десять гипотез без подтверждённых данных из кабинетов. Новые поисковые страницы и файлы эксперимента для ИИ в выпуск не добавлены.
