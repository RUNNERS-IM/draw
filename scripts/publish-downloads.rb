#!/usr/bin/env ruby
require 'yaml'
require 'date'
require 'time'
require 'digest'
require 'open3'
require 'tmpdir'
require 'uri'

app, version, source = ARGV
abort '배포 인수가 잘못되었습니다.' unless %w[monitor split draw remote].include?(app) && version&.match?(/\A[0-9.]+\z/)
bucket = 'runners-downloads'
origin = "https://download.runners.im/#{app}"
manifests = %w[latest-mac.yml latest.yml latest-linux.yml]
manifests << 'appcast.xml' if app == 'split'
artifacts = Dir.children(source).select do |name|
  name.match?(/\A[A-Za-z0-9_.+-]+\z/) && name.match?(/-#{Regexp.escape(version)}[.-]/) &&
    File.file?(File.join(source, name))
end.sort
abort '설치 파일이 없습니다.' if artifacts.empty?

aliases = case app
          when 'split'
            {
              'split-macos.dmg' => "Split-#{version}.dmg",
              'split-windows-x64-setup.exe' => "Split-#{version}-windows-x64-setup.exe",
              'split-linux-x86_64.AppImage' => "Split-#{version}-linux-x86_64.AppImage",
              'split-linux-amd64.deb' => "Split-#{version}-linux-amd64.deb"
            }
          when 'draw'
            {
              'draw-macos-arm64.dmg' => "Draw-#{version}-mac-arm64.dmg",
              'draw-macos-x64.dmg' => "Draw-#{version}-mac-x64.dmg",
              'draw-windows-x64-setup.exe' => "draw-#{version}-windows-x64-setup.exe",
              'draw-linux-x86_64.AppImage' => "draw-#{version}-linux-x86_64.AppImage",
              'draw-linux-amd64.deb' => "draw-#{version}-linux-amd64.deb"
            }
          when 'monitor'
            {
              'monitor-macos-arm64.dmg' => "Monitor-#{version}-mac-arm64.dmg",
              'monitor-macos-x64.dmg' => "Monitor-#{version}-mac-x64.dmg",
              'monitor-windows-x64-setup.exe' => "monitor-#{version}-windows-x64-setup.exe",
              'monitor-linux-x86_64.AppImage' => "monitor-#{version}-linux-x86_64.AppImage",
              'monitor-linux-amd64.deb' => "monitor-#{version}-linux-amd64.deb",
              'monitor-linux-x86_64.rpm' => "monitor-#{version}-linux-x86_64.rpm"
            }
          when 'remote'
            {
              'remotrol-macos-arm64.dmg' => "Remotrol-#{version}-mac-arm64.dmg",
              'remotrol-macos-x64.dmg' => "Remotrol-#{version}-mac-x64.dmg",
              'remotrol-windows-x64-setup.exe' => "remotrol-#{version}-windows-x64-setup.exe",
              'remotrol-linux-x86_64.AppImage' => "remotrol-#{version}-linux-x86_64.AppImage",
              'remotrol-linux-amd64.deb' => "remotrol-#{version}-linux-amd64.deb"
            }
          else
            {}
          end

def run(*command)
  abort "명령 실패: #{command[0]} #{command[1]}" unless system(*command)
end

# 출시 안 된 판 = GitHub 에 v<판> 태그가 없고, 올라가 있는 업데이트 목록 어디에도 그 판 주소가 없다.
# 이때만 같은 판 폴더의 다른 파일을 덮어쓴다(사용자 답 2A). 확인이 안 되면 출시된 판으로 본다.
def unreleased?(bucket, app, version, manifests)
  repo = ENV.fetch('GITHUB_REPOSITORY', '')
  return false if repo.empty?

  _, err, status = Open3.capture3('gh', 'api', "repos/#{repo}/git/ref/tags/v#{version}")
  return false if status.success? || !err.include?('HTTP 404')

  Dir.mktmpdir('runners-manifest-') do |dir|
    manifests.all? do |manifest|
      out = File.join(dir, manifest)
      _, err, status = Open3.capture3('aws', 's3api', 'get-object', '--bucket', bucket,
                                      '--key', "#{app}/#{manifest}", out)
      next err.include?('NoSuchKey') unless status.success?

      !File.read(out).include?("#{version}/")
    end
  end
end

def file_path(files, path)
  abort '목록의 설치 파일 이름이 잘못되었습니다.' unless path.is_a?(String)
  name = URI::DEFAULT_PARSER.unescape(path)
  abort "목록에 올릴 파일이 없습니다: #{path}" unless files.include?(name)
  name
end

aliases.each do |name, versioned|
  original = File.join(source, file_path(artifacts, versioned))
  fixed = File.join(source, name)
  unless File.file?(fixed) && File.size(fixed) == File.size(original) &&
         Digest::SHA512.file(fixed) == Digest::SHA512.file(original)
    abort "고정 이름의 파일이 판별 파일과 다릅니다: #{name}"
  end
end

Dir.mktmpdir('runners-downloads-') do |stage|
  manifests.each do |manifest|
    input = File.join(source, manifest)
    output = File.join(stage, manifest)
    if manifest == 'appcast.xml'
      zip = file_path(artifacts, "Split-#{version}-mac.zip")
      xml = File.read(input)
      replaced = xml.sub(/(<enclosure url=")[^"]+"/, "\\1#{origin}/#{version}/#{zip}\"")
      abort 'appcast에 서명된 설치 파일 주소가 없습니다.' if xml == replaced || !replaced.include?('sparkle:edSignature=')
      File.write(output, replaced)
      next
    end

    info = YAML.safe_load(File.read(input), permitted_classes: [Time, Date])
    entries = info.fetch('files')
    abort "변경 내역 또는 파일 목록이 비어 있습니다: #{manifest}" if info.fetch('releaseNotes').strip.empty? || entries.empty?
    entries.each do |entry|
      name = file_path(artifacts, entry.fetch('url'))
      artifact = File.join(source, name)
      abort "목록의 크기가 다릅니다: #{name}" unless File.size(artifact) == entry.fetch('size')
      abort "목록의 해시가 다릅니다: #{name}" unless Digest::SHA512.file(artifact).base64digest == entry.fetch('sha512')
      entry['url'] = "#{version}/#{name}"
    end
    info['path'] = "#{version}/#{file_path(artifacts, info['path'])}" if info['path']
    info['releaseDate'] = info['releaseDate'].iso8601(3) if info['releaseDate'].is_a?(Time)
    File.write(output, YAML.dump(info))
  end

  replaced = []
  artifacts.each do |name|
    artifact = File.join(source, name)
    key = "#{app}/#{version}/#{name}"
    checksum = Digest::SHA256.file(artifact).base64digest
    uploaded = system('aws', 's3api', 'put-object', '--bucket', bucket, '--key', key, '--body', artifact,
                      '--if-none-match', '*', '--checksum-sha256', checksum,
                      '--cache-control', 'public, max-age=31536000, immutable', out: File::NULL)
    next if uploaded

    stored, status = Open3.capture2('aws', 's3api', 'head-object', '--bucket', bucket, '--key', key,
                                    '--checksum-mode', 'ENABLED', '--query', 'ChecksumSHA256', '--output', 'text')
    next if status.success? && stored.strip == checksum

    abort "기존 판별 파일의 내용이 다릅니다: #{name}" unless unreleased?(bucket, app, version, manifests)

    warn "::warning::출시 안 된 판이라 다시 올립니다: #{key}"
    # 버킷 정책은 조건 없는 덮어쓰기를 막고 if-match 덮어쓰기만 받는다(infra-core #166).
    etag, status = Open3.capture2('aws', 's3api', 'head-object', '--bucket', bucket, '--key', key,
                                  '--query', 'ETag', '--output', 'text')
    abort "기존 판별 파일의 ETag 를 읽지 못했습니다: #{name}" unless status.success?
    run('aws', 's3api', 'put-object', '--bucket', bucket, '--key', key, '--body', artifact,
        '--if-match', etag.strip, '--checksum-sha256', checksum,
        '--cache-control', 'public, max-age=31536000, immutable', out: File::NULL)
    replaced << "/#{key}"
  end

  # 앞선 실패한 시도가 같은 판 주소를 CloudFront 에 남겼을 수 있어(1년 캐시), 받아 보기 전에 판 폴더를 비운다.
  # 2.6.123102 에서 S3 는 새 파일인데 공개 주소가 옛 dmg 를 내줘 멈춘 일이 있었다.
  unless ENV.fetch('DOWNLOAD_CF_ID', '').empty?
    run('aws', 'cloudfront', 'create-invalidation', '--distribution-id', ENV.fetch('DOWNLOAD_CF_ID'),
        '--paths', "/#{app}/#{version}/*", out: File::NULL)
    sleep 60
  end

  # 파일을 통째로 받지 않고 머리글만 본다(2.7.10101 출시 확인에서 dmg 를 47번 받아 1.9GB 가 나갔다).
  # put-object 한 번으로 올린 파일의 ETag 는 내용의 MD5 라, 크기와 ETag 로 공개 주소가 새 파일을 내주는지 안다.
  artifacts.each do |name|
    artifact = File.join(source, name)
    headers, status = Open3.capture2('curl', '--fail', '--silent', '--show-error', '--retry', '3', '--head',
                                     "#{origin}/#{version}/#{name}")
    abort "공개 주소의 머리글을 읽지 못했습니다: #{name}" unless status.success?
    size = headers[/^content-length:\s*(\d+)/i, 1].to_i
    etag = headers[/^etag:\s*"?([0-9a-f]+)"?/i, 1]
    abort "공개 주소의 파일이 다릅니다: #{name}" unless size == File.size(artifact) &&
                                                       etag == Digest::MD5.file(artifact).hexdigest
  end

  aliases.each_key do |name|
    run('aws', 's3', 'cp', File.join(source, name), "s3://#{bucket}/#{app}/#{name}",
        '--cache-control', 'no-cache', '--only-show-errors')
  end

  manifests.each do |name|
    run('aws', 's3', 'cp', File.join(stage, name), "s3://#{bucket}/#{app}/#{name}",
        '--cache-control', 'no-cache', '--only-show-errors')
  end

  id = ENV.fetch('DOWNLOAD_CF_ID', '')
  if id.empty?
    warn '::warning::CloudFront 배포 번호가 없어 업데이트 목록과 고정 이름의 캐시 무효화만 건너뜁니다.'
  else
    run('aws', 'cloudfront', 'create-invalidation', '--distribution-id', id,
        '--paths', *(manifests + aliases.keys).map { |name| "/#{app}/#{name}" })
  end
end
