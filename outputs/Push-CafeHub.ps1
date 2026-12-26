$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$expectedRemote = 'https://github.com/Thesara23/cafehub.git'
$gitDir = Join-Path $repo 'work\github-import.git'
$repoTrust = 'safe.directory=' + $repo.Replace('\', '/')
$indexTrust = 'safe.directory=' + $gitDir.Replace('\', '/')

function Invoke-Git {
    & git.exe -c $repoTrust -C $repo @args
    if ($LASTEXITCODE -ne 0) { throw "Git returned exit code $LASTEXITCODE." }
}

$localHeads = @(Invoke-Git for-each-ref '--format=%(refname)' refs/heads)
if ($localHeads) { throw 'The local repository already has a commit. Review its history before importing.' }

$branch = Invoke-Git symbolic-ref --short HEAD
if ($branch -ne 'main') { throw 'Expected the original project to be on main.' }

$remoteNames = @(Invoke-Git remote)
if ($remoteNames -contains 'origin') {
    if ((Invoke-Git remote get-url origin) -ne $expectedRemote) { throw 'The local origin points to a different repository.' }
} else {
    Invoke-Git remote add origin $expectedRemote
}

Write-Host 'Connecting to the private CaféHub repository. Complete the GitHub sign-in if Git prompts you.'
Invoke-Git fetch origin main
$base = Invoke-Git rev-parse FETCH_HEAD
$remoteFiles = @(Invoke-Git ls-tree --name-only $base)
if ($remoteFiles.Count -ne 1 -or $remoteFiles[0] -ne 'README.md') {
    throw 'The remote already contains project files. Use a normal pull request or merge to preserve them.'
}

$files = & git.exe -c $indexTrust --git-dir=$gitDir ls-files
if ($LASTEXITCODE -ne 0 -or -not $files) { throw 'The prepared source file list is unavailable.' }
if ((Test-Path (Join-Path $repo 'mobile/package-lock.json')) -and $files -notcontains 'mobile/package-lock.json') {
    $files += 'mobile/package-lock.json'
}
Invoke-Git -c core.autocrlf=input add -- @files
Invoke-Git diff --cached --check
$tree = Invoke-Git write-tree
$commit = Invoke-Git commit-tree $tree -p $base -m 'Import CafeHub web and mobile applications'
Invoke-Git update-ref refs/heads/main $commit
Invoke-Git push --set-upstream origin main
Write-Host 'CaféHub was pushed to https://github.com/Thesara23/cafehub'
