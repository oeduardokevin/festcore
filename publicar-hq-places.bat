@echo off
setlocal
cd /d "%~dp0"

echo ===============================================
echo  FestCore - Publicar a busca do Google Maps
echo ===============================================
echo.

echo Verificando login no Supabase...
call npx --yes supabase projects list >nul 2>&1
if errorlevel 1 (
    echo.
    echo Nao esta logado no Supabase. Vamos fazer o login agora:
    echo  1. Aperte ENTER quando pedir - o navegador vai abrir.
    echo  2. Entre na conta do Supabase onde esta o projeto FESTCORE.
    echo  3. Confirme o acesso e volte para esta janela.
    echo.
    call npx --yes supabase login
    if errorlevel 1 (
        echo.
        echo Nao foi possivel fazer login. Abra este arquivo de novo e tente outra vez.
        pause
        exit /b 1
    )
) else (
    echo Login OK.
)

echo.
echo Publicando a funcao hq-places no projeto FestCore...
call npx --yes supabase functions deploy hq-places --project-ref rpaqfkwyzhekumpqmtfd
if errorlevel 1 (
    echo.
    echo Algo deu errado na publicacao. Copie a mensagem acima e me mande.
    pause
    exit /b 1
)

echo.
echo ===============================================
echo  Funcao publicada.
echo  Falta so cadastrar a chave do Google em
echo  Supabase - Edge Functions - Secrets:
echo     nome:  GOOGLE_PLACES_API_KEY
echo ===============================================
pause
endlocal
