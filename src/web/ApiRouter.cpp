#include "enlarger/ApiRouter.h"

#include "enlarger/WebAssets.h"

#include <cerrno>
#include <cstdlib>
#include <map>
#include <sstream>

namespace enlarger {
namespace {

std::string jsonEscape(const std::string& input) {
  std::string output;
  output.reserve(input.size());
  for (const char character : input) {
    switch (character) {
      case '"': output += "\\\""; break;
      case '\\': output += "\\\\"; break;
      case '\n': output += "\\n"; break;
      case '\r': output += "\\r"; break;
      case '\t': output += "\\t"; break;
      default:
        if (static_cast<unsigned char>(character) >= 0x20) {
          output += character;
        }
    }
  }
  return output;
}

int hexValue(char character) {
  if (character >= '0' && character <= '9') return character - '0';
  if (character >= 'a' && character <= 'f') return character - 'a' + 10;
  if (character >= 'A' && character <= 'F') return character - 'A' + 10;
  return -1;
}

std::string urlDecode(const std::string& input) {
  std::string output;
  output.reserve(input.size());
  for (std::size_t index = 0; index < input.size(); ++index) {
    if (input[index] == '+') {
      output += ' ';
    } else if (input[index] == '%' && index + 2 < input.size()) {
      const int high = hexValue(input[index + 1]);
      const int low = hexValue(input[index + 2]);
      if (high >= 0 && low >= 0) {
        output += static_cast<char>((high << 4) | low);
        index += 2;
      } else {
        output += input[index];
      }
    } else {
      output += input[index];
    }
  }
  return output;
}

std::map<std::string, std::string> parseForm(const std::string& body) {
  std::map<std::string, std::string> fields;
  std::size_t start = 0;
  while (start <= body.size()) {
    const std::size_t end = body.find('&', start);
    const std::string pair = body.substr(start, end - start);
    const std::size_t separator = pair.find('=');
    if (separator != std::string::npos) {
      fields[urlDecode(pair.substr(0, separator))] =
          urlDecode(pair.substr(separator + 1));
    }
    if (end == std::string::npos) break;
    start = end + 1;
  }
  return fields;
}

bool parseUnsigned(const std::map<std::string, std::string>& fields,
                   const std::string& key, unsigned long& value) {
  const auto found = fields.find(key);
  if (found == fields.end() || found->second.empty()) return false;
  char* tail = nullptr;
  errno = 0;
  const unsigned long parsed = std::strtoul(found->second.c_str(), &tail, 10);
  if (errno != 0 || tail == found->second.c_str() || *tail != '\0') return false;
  value = parsed;
  return true;
}

bool parseSlotPath(const std::string& path, std::size_t& slot,
                   std::string& suffix) {
  constexpr const char* prefix = "/api/presets/";
  if (path.rfind(prefix, 0) != 0) return false;
  const std::string remainder = path.substr(std::char_traits<char>::length(prefix));
  const std::size_t slash = remainder.find('/');
  const std::string slotText = remainder.substr(0, slash);
  if (slotText.empty()) return false;
  char* tail = nullptr;
  const unsigned long parsed = std::strtoul(slotText.c_str(), &tail, 10);
  if (*tail != '\0' || parsed >= kPresetCount) return false;
  slot = static_cast<std::size_t>(parsed);
  suffix = slash == std::string::npos ? "" : remainder.substr(slash);
  return true;
}

const char* modeName(OperatingMode mode) {
  switch (mode) {
    case OperatingMode::Idle: return "idle";
    case OperatingMode::Exposing: return "exposing";
    case OperatingMode::Alignment: return "alignment";
  }
  return "idle";
}

const char* formatName(FilmFormat format) {
  return format == FilmFormat::ThirtyFiveMm ? "35mm" : "120";
}

}  // namespace

HttpResponse ApiRouter::handle(const HttpRequest& request) {
  if (request.method == "GET" && (request.path == "/" || request.path == "/index.html")) {
    return {200, "text/html; charset=utf-8", "",
            reinterpret_cast<const char*>(web::kIndexHtml),
            web::kIndexHtmlSize, web::kIndexHtmlGzip};
  }
  if (request.method == "GET" && request.path == "/api/state") {
    return stateResponse();
  }
  if (request.method != "GET" && !request.trustedClient) {
    return error(403, "Missing control request header");
  }
  if (request.method == "PUT" && request.path == "/api/settings") {
    const auto fields = parseForm(request.body);
    unsigned long red = 0, green = 0, blue = 0, exposureMs = 0;
    unsigned long compensate = controller_.working().compensate ? 1 : 0;
    unsigned long brightness = controller_.working().brightnessPercent;
    if (fields.count("compensate") != 0 &&
        !parseUnsigned(fields, "compensate", compensate)) {
      return error(400, "Invalid settings");
    }
    if (fields.count("brightness") != 0 &&
        !parseUnsigned(fields, "brightness", brightness)) {
      return error(400, "Invalid settings");
    }
    if (!parseUnsigned(fields, "red", red) ||
        !parseUnsigned(fields, "green", green) ||
        !parseUnsigned(fields, "blue", blue) ||
        !parseUnsigned(fields, "exposureMs", exposureMs) || red > kPwmMaximum ||
        green > kPwmMaximum || blue > kPwmMaximum || exposureMs > UINT32_MAX ||
        compensate > 1 || brightness < 1 || brightness > 100 ||
        !controller_.setWorking({{static_cast<std::uint16_t>(red),
                                  static_cast<std::uint16_t>(green),
                                  static_cast<std::uint16_t>(blue)},
                                 static_cast<std::uint32_t>(exposureMs),
                                 compensate == 1,
                                 static_cast<std::uint8_t>(brightness)})) {
      return error(400, "Invalid settings");
    }
    return stateResponse();
  }
  if (request.method == "POST" && request.path == "/api/exposure/start") {
    return controller_.startExposure() ? stateResponse()
                                       : error(409, "Exposure could not start");
  }
  if (request.method == "POST" && request.path == "/api/alignment/start") {
    return controller_.startAlignment() ? stateResponse()
                                        : error(409, "Alignment could not start");
  }
  if (request.method == "POST" && request.path == "/api/cancel") {
    controller_.cancel();
    return stateResponse();
  }
  if (request.method == "POST" && request.path == "/api/alignment/cancel") {
    if (controller_.mode() == OperatingMode::Alignment) controller_.cancel();
    return stateResponse();
  }
  if (request.method == "POST" && request.path == "/api/exposure/cancel") {
    if (controller_.mode() == OperatingMode::Exposing) controller_.cancel();
    return stateResponse();
  }

  std::size_t slot = 0;
  std::string suffix;
  if (parseSlotPath(request.path, slot, suffix)) {
    if (request.method == "PUT" && suffix.empty()) {
      const auto fields = parseForm(request.body);
      const auto name = fields.find("name");
      const auto format = fields.find("format");
      if (name == fields.end() || format == fields.end()) {
        return error(400, "Name and format are required");
      }
      const FilmFormat filmFormat = format->second == "35mm"
                                        ? FilmFormat::ThirtyFiveMm
                                        : FilmFormat::OneTwenty;
      if ((format->second != "35mm" && format->second != "120") ||
          !controller_.savePreset(slot, name->second, filmFormat)) {
        return error(400, "Invalid preset");
      }
      return stateResponse();
    }
    if (request.method == "POST" && suffix == "/load") {
      return controller_.loadPreset(slot) ? stateResponse()
                                          : error(404, "Preset is empty");
    }
    if (request.method == "DELETE" && suffix.empty()) {
      return controller_.deletePreset(slot) ? stateResponse()
                                            : error(404, "Preset was not found");
    }
  }
  return error(404, "Not found");
}

HttpResponse ApiRouter::stateResponse() const {
  const auto& working = controller_.working();
  std::ostringstream json;
  json << "{\"mode\":\"" << modeName(controller_.mode()) << "\",";
  json << "\"remainingMs\":" << controller_.remainingMs() << ',';
  json << "\"exposureTotalMs\":" << controller_.exposureTotalMs() << ',';
  json << "\"actualExposureMs\":" << scaledForExposure(working).exposureMs << ',';
  json << "\"working\":{\"red\":" << static_cast<unsigned>(working.rgb.red)
       << ",\"green\":" << static_cast<unsigned>(working.rgb.green)
       << ",\"blue\":" << static_cast<unsigned>(working.rgb.blue)
       << ",\"exposureMs\":" << working.exposureMs
       << ",\"compensate\":" << (working.compensate ? "true" : "false")
       << ",\"brightness\":" << static_cast<unsigned>(working.brightnessPercent)
       << "},\"presets\":[";
  for (std::size_t slot = 0; slot < kPresetCount; ++slot) {
    if (slot != 0) json << ',';
    const auto preset = controller_.preset(slot);
    if (!preset.has_value()) {
      json << "null";
      continue;
    }
    json << "{\"slot\":" << slot << ",\"name\":\""
         << jsonEscape(preset->name) << "\",\"format\":\""
         << formatName(preset->format) << "\",\"red\":"
         << static_cast<unsigned>(preset->settings.rgb.red) << ",\"green\":"
         << static_cast<unsigned>(preset->settings.rgb.green) << ",\"blue\":"
         << static_cast<unsigned>(preset->settings.rgb.blue)
         << ",\"exposureMs\":" << preset->settings.exposureMs
         << ",\"brightness\":"
         << static_cast<unsigned>(preset->settings.brightnessPercent) << '}';
  }
  json << "]}";
  return {200, "application/json; charset=utf-8", json.str()};
}

HttpResponse ApiRouter::error(int status, const std::string& message) const {
  return {status, "application/json; charset=utf-8",
          "{\"error\":\"" + jsonEscape(message) + "\"}"};
}

}  // namespace enlarger
