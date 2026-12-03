# Arquivo TRENNLUX no Windows

Use um único PC para processar o scanner. O scanner continua a escrever na pasta habitual. Escolha uma segunda pasta de arquivo sincronizada pelo pCloud, com permissão de leitura e escrita e espaço em disco. O programa lê os originais e cria cópias verificadas por SHA-256. O índice contém dados pessoais e propostas de fotografia. Guarde-o numa pasta privada.

1. Instale Python 3.11 ou superior e Tesseract OCR com os idiomas alemão, português e inglês. Instale as dependências deste diretório com `py -m pip install -r requirements.txt`.
2. Exporte do painel a lista de clientes com os campos `id`, `name` e, quando conhecida, `birthDate` no formato AAAA-MM-DD.
3. Execute no PowerShell, ajustando os caminhos.

```powershell
py arquivo.py --entrada "C:\Scanner" --arquivo "P:\TRENNLUX\Arquivo" --clientes "C:\TRENNLUX\clientes.json" --tesseract "C:\Program Files\Tesseract-OCR\tesseract.exe"
```

4. Importe `trennlux-arquivo.json` no painel. As imagens de rosto são propostas para revisão na ficha do cliente. Para execução periódica, use o Agendador de Tarefas do Windows com os mesmos argumentos e a mesma conta Windows que sincroniza o pCloud.

O verde exige uma única correspondência de nome completo e data de nascimento no texto. O amarelo assinala nomes sem confirmação, vários clientes ou análise parcial. O vermelho assinala ausência de correspondência ou falha de leitura. Os dois últimos seguem para DOCUMENTOS POR IDENTIFICAR. Os nomes das cópias e das pastas de cliente usam identificadores técnicos. Consulte o índice para obter o nome original.

São aceites PDF, JPEG, PNG e TIFF. O processamento analisa até oito páginas por ficheiro e mantém a cópia completa. Ficheiros alterados nos últimos dez segundos ficam para a execução seguinte. Voltar a executar evita duplicação por conteúdo. O índice é atualizado a cada 50 cópias e no fim de cada execução, incluindo documentos com falhas de OCR que exigem revisão. A deteção local de um único rosto propõe um recorte e depende da legibilidade e orientação da fotografia. Nos currículos com uma única imagem vertical embebida, também é possível propor essa imagem. A seleção final cabe ao operador.

Se o programa for interrompido e o bloqueio persistir, confirme que terminou no Gestor de Tarefas antes de remover o ficheiro `.trennlux-em-processamento` da pasta de arquivo. A sincronização pCloud depende da sessão e das permissões do seu computador.
