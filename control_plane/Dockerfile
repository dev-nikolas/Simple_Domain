# Multi-stage optimized production build for RELIC Control Plane (.NET 11)
FROM mcr.microsoft.com/dotnet/sdk:11.0-preview AS build
WORKDIR /src

COPY *.csproj ./
RUN dotnet restore

COPY . ./
RUN dotnet publish -c Release -o /app/publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:11.0-preview AS runtime
WORKDIR /app

ENV ASPNETCORE_URLS=http://0.0.0.0:4100 \
    DOTNET_EnableDiagnostics=0

COPY --from=build /app/publish .

EXPOSE 4100
ENTRYPOINT ["dotnet", "ControlPlane.dll"]
