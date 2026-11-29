using System.Text.Json;

namespace ControlPlane.Infrastructure;

public sealed class JsonStorage
{
    private readonly object _lock = new();
    private static readonly JsonSerializerOptions JsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        WriteIndented = true
    };

    public T ReadOrDefault<T>(string path, Func<T> factory)
    {
        lock (_lock)
        {
            if (!File.Exists(path)) return factory();
            try
            {
                var json = File.ReadAllText(path);
                return JsonSerializer.Deserialize<T>(json, JsonOptions) ?? factory();
            }
            catch
            {
                return factory();
            }
        }
    }

    public void WriteAtomic<T>(string path, T data)
    {
        lock (_lock)
        {
            var dir = Path.GetDirectoryName(path);
            if (!string.IsNullOrEmpty(dir))
                Directory.CreateDirectory(dir);

            var tmp = path + ".tmp";
            var json = JsonSerializer.Serialize(data, JsonOptions);
            File.WriteAllText(tmp, json);
            File.Move(tmp, path, overwrite: true);
        }
    }
}
