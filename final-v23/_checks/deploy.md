# «Цель миллион» · комплект для ИТ · v23

[Скачать final-v23-server.zip](https://github.com/MusaMusaevAI/supermillionlanding/raw/refs/heads/main/final-v23-server/final-v23-server.zip) · [SHA256SUMS для ZIP](https://github.com/MusaMusaevAI/supermillionlanding/raw/refs/heads/main/final-v23-server/SHA256SUMS) · [Исходники](https://github.com/MusaMusaevAI/supermillionlanding/tree/main/final-v23)

**Начните с [00-README.txt](00-README.txt).** Русская инструкция лежит в корне архива и открывается в Блокноте. В ней описаны публикация, проверка калькулятора, PDF и Яндекс Метрики.

Рабочий адрес — https://million.gazfond-pn.ru/. Публикуйте только содержимое папки `public/` со всеми вложенными папками. Файл `public/index.html` должен открываться по адресу сайта без дополнительных путей.

| В корне ZIP | Назначение |
| --- | --- |
| `00-README.txt` | Порядок действий и проверки после публикации |
| `public/` | Готовый статический сайт |
| `site.sha256` | Контрольные суммы файлов сайта. Проверяются из папки `public/` |
| `nginx-headers.conf.example` | Необязательный пример заголовков для Nginx |

Файл `SHA256SUMS` для проверки самого ZIP скачивается отдельно из той же версии репозитория. В Linux выполните команды в папке с обоими файлами. Используйте новый каталог `release-final-v23`.

```sh
sha256sum -c SHA256SUMS &&
  mkdir release-final-v23 &&
  unzip -q final-v23-server.zip -d release-final-v23 &&
  (cd release-final-v23/public && sha256sum -c ../site.sha256)
```

При любой ошибке проверки остановите публикацию.
