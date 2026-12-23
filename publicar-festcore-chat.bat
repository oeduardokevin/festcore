@echo off
setlocal
cd /d "%~dp0"

echo ===============================================
echo  FestCore - Publicar o atendimento com IA da pagina do FestCore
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
echo Publicando a funcao festcore-chat (atendimento com IA na pagina do FestCore) no projeto FestCore...
call npx --yes supabase functions deploy festcore-chat --project-ref rpaqfkwyzhekumpqmtfd --no-verify-jwt
if errorlevel 1 (
    echo.
    echo Algo deu errado na publicacao. Copie a mensagem acima e me mande.
    pause
    exit /b 1
)

echo.
echo ===============================================
echo  Funcao publicada.
echo  O chat usa a mesma chave da OpenAI que ja existe
echo  (OPENAI_API_KEY). Nada mais a cadastrar.
echo ===============================================
pause
endlocal
