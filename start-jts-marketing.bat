@echo off
title JTS GrowthOS - AI Lead Generation ^& Omnichannel Marketing Hub
echo ===================================================================
echo   Starting JTS GrowthOS (India ^& UAE Marketing Automation Engine)
echo   Backend API : http://localhost:5080
echo   Frontend UI : http://localhost:5180
echo ===================================================================
start "JTS Backend API" cmd /k "cd /d E:\JTS-Marketing-Hub\backend && npm start"
timeout /t 2 /nobreak >nul
start "JTS Frontend UI" cmd /k "cd /d E:\JTS-Marketing-Hub\frontend && npm run dev"
timeout /t 3 /nobreak >nul
start http://localhost:5180
echo All services started! Opening browser...
