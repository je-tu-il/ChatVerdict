Pod::Spec.new do |s|
  s.name = 'ChatverdictOcr'
  s.version = '1.0.0'
  s.summary = 'Lecture de captures sur le téléphone'
  s.license = 'MIT'
  s.homepage = 'https://github.com/je-tu-il/ChatVerdict'
  s.author = 'je-tu-il'
  s.source = { :git => 'https://github.com/je-tu-il/ChatVerdict.git', :tag => s.version.to_s }
  s.source_files = 'ios/**/*.swift'
  s.ios.deployment_target = '14.0'
  s.dependency 'Capacitor'
  s.swift_version = '5.1'
end
