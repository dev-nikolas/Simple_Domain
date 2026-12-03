using StackExchange.Redis;

namespace ControlPlane.Infrastructure.Redis;

internal static class RedisOptionsParser
{
    public static ConfigurationOptions Parse(string redisUrl)
    {
        if (redisUrl.StartsWith("redis://", StringComparison.OrdinalIgnoreCase) ||
            redisUrl.StartsWith("rediss://", StringComparison.OrdinalIgnoreCase))
        {
            var uri = new Uri(redisUrl);
            var options = new ConfigurationOptions
            {
                Ssl = uri.Scheme.Equals("rediss", StringComparison.OrdinalIgnoreCase)
            };
            var host = string.IsNullOrWhiteSpace(uri.Host) ? "localhost" : uri.Host;
            var port = uri.Port > 0 ? uri.Port : 6379;
            options.EndPoints.Add(host, port);

            if (!string.IsNullOrEmpty(uri.UserInfo))
            {
                var parts = uri.UserInfo.Split(':', 2);
                if (parts.Length == 2)
                {
                    if (!string.IsNullOrEmpty(parts[0])) options.User = Uri.UnescapeDataString(parts[0]);
                    options.Password = Uri.UnescapeDataString(parts[1]);
                }
                else
                {
                    options.Password = Uri.UnescapeDataString(parts[0]);
                }
            }

            if (uri.AbsolutePath.Length > 1 && int.TryParse(uri.AbsolutePath.Trim('/'), out var dbIdx))
            {
                options.DefaultDatabase = dbIdx;
            }
            return options;
        }

        return ConfigurationOptions.Parse(redisUrl);
    }
}
