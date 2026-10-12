cmake_minimum_required(VERSION 3.20)
project(enlarger_firmware VERSION 0.1.0 LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

add_library(enlarger_core
  src/core/EnlargerController.cpp
  src/core/InMemoryStore.cpp
  src/web/ApiRouter.cpp
  src/web/HttpProtocol.cpp
  src/web/WebAssets.cpp
)
target_include_directories(enlarger_core PUBLIC include)
target_compile_options(enlarger_core PRIVATE -Wall -Wextra -Wpedantic)

if(APPLE OR UNIX)
  add_executable(enlarger-preview
    src/platform/native/NativeAdapters.cpp
    src/platform/native/NativeHttpServer.cpp
    src/platform/native/main.cpp
  )
  target_link_libraries(enlarger-preview PRIVATE enlarger_core)
  target_compile_options(enlarger-preview PRIVATE -Wall -Wextra -Wpedantic)
endif()

enable_testing()
add_executable(enlarger-tests tests/test_main.cpp)
target_link_libraries(enlarger-tests PRIVATE enlarger_core)
target_compile_options(enlarger-tests PRIVATE -Wall -Wextra -Wpedantic)
add_test(NAME enlarger-tests COMMAND enlarger-tests)
