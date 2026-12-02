@echo off
chcp 65001 >nul
echo Запуск локального сервера АниНовинки на http://localhost:8000 ...
echo Чтобы остановить сервер, закройте это окно или нажмите Ctrl+C.
start "" http://localhost:8000
python -m http.server 8000
