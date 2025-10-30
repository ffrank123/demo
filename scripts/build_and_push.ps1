Param(
  [Parameter(Mandatory=$true)][string]$DockerHubUser,
  [Parameter(Mandatory=$true)][string]$ImagePrefix,
  [string]$Tag = "latest"
)

Write-Host "Building images..."
docker build -t $DockerHubUser/$ImagePrefix-chat:$Tag ./chat
docker build -t $DockerHubUser/$ImagePrefix-dashboard:$Tag ./dashboard
docker build -t $DockerHubUser/$ImagePrefix-nginx:$Tag ./nginx

Write-Host "Pushing images..."
docker push $DockerHubUser/$ImagePrefix-chat:$Tag
docker push $DockerHubUser/$ImagePrefix-dashboard:$Tag
docker push $DockerHubUser/$ImagePrefix-nginx:$Tag

Write-Host "Done."


