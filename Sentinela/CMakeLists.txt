cmake_minimum_required(VERSION 3.22)
project(Sentinela VERSION 1.0.0 LANGUAGES C CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
if(MSVC)
  # runtime estático: o .vst3 não depende de instalar o Visual C++ Redistributable
  set(CMAKE_MSVC_RUNTIME_LIBRARY "MultiThreaded$<$<CONFIG:Debug>:Debug>")
endif()

# JUCE: use -DJUCE_DIR=/caminho/para/JUCE ou deixe baixar automaticamente
set(JUCE_DIR "" CACHE PATH "Pasta do JUCE (opcional)")
if(JUCE_DIR)
  add_subdirectory(${JUCE_DIR} JUCE)
else()
  include(FetchContent)
  FetchContent_Declare(JUCE
    GIT_REPOSITORY https://github.com/juce-framework/JUCE.git
    GIT_TAG 8.0.15
    GIT_SHALLOW TRUE)
  FetchContent_MakeAvailable(JUCE)
endif()

juce_add_plugin(Sentinela
  COMPANY_NAME "Mateus Audio"
  PRODUCT_NAME "Sentinela"
  BUNDLE_ID "com.mateusaudio.sentinela"
  PLUGIN_MANUFACTURER_CODE Mtau
  PLUGIN_CODE Sntl
  FORMATS VST3 Standalone
  IS_SYNTH FALSE
  NEEDS_MIDI_INPUT FALSE
  NEEDS_MIDI_OUTPUT FALSE
  IS_MIDI_EFFECT FALSE
  EDITOR_WANTS_KEYBOARD_FOCUS FALSE
  COPY_PLUGIN_AFTER_BUILD FALSE
  VST3_CATEGORIES Fx EQ Tools
  DESCRIPTION "Supressor automatico de microfonia")

target_sources(Sentinela PRIVATE
  Source/PluginProcessor.cpp
  Source/PluginEditor.cpp)

target_compile_definitions(Sentinela PUBLIC
  JUCE_WEB_BROWSER=0
  JUCE_USE_CURL=0
  JUCE_VST3_CAN_REPLACE_VST2=0
  JUCE_DISPLAY_SPLASH_SCREEN=0)

target_link_libraries(Sentinela
  PRIVATE juce::juce_audio_utils juce::juce_dsp
  PUBLIC juce::juce_recommended_config_flags juce::juce_recommended_lto_flags juce::juce_recommended_warning_flags)

# Testes do motor (sem JUCE)
option(SENTINELA_TESTS "Compilar testes de simulação" ON)
if(SENTINELA_TESTS)
  enable_testing()
  add_executable(sentinela_tests tests/SimTest.cpp)
  add_test(NAME simulacao COMMAND sentinela_tests)
endif()
